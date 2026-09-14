/**
 * Documents administratifs.
 *
 * BCEF envoie parfois un document à faire signer ou à compléter (contrat de
 * mise à disposition d'un chauffeur, attestation, conditions particulières).
 * L'admin dépose le fichier, l'affecte à un ou plusieurs comptes, puis valide
 * ou rejette les réponses reçues.
 *
 * ⚠️ Le fichier s'envoie en second temps : `POST /v1/admin/documents` crée
 * l'entrée en JSON, `POST /v1/admin/documents/{id}/file` y attache le fichier.
 * ⚠️ La validation d'une réponse passe par l'affectation, pas par le document :
 * `PATCH /v1/admin/assignments/{id}/approve|reject`.
 * ⚠️ Aucune route de recherche d'utilisateur dédiée à l'affectation : la liste
 * est chargée en un lot large (100 comptes) puis filtrée côté navigateur.
 */

import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  PaperclipIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import { DEFAULT_PER_PAGE } from '@/lib/constants';
import { formatDate, formatDateTime, fullName } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { AdminDocument, DocumentAssignment } from '@/types/models';
import { PROVIDER_ROLES } from '@/types/models';

/** Taille du lot de comptes proposés à l'affectation. */
const PICKER_SIZE = 100;

const FILE_ACCEPT = 'application/pdf,image/jpeg,image/png';
const FILE_MAX_BYTES = 5 * 1024 * 1024;
const MIN_REASON_LENGTH = 10;

interface FormState {
  title: string;
  description: string;
  requires_response: boolean;
}

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  requires_response: false,
};

function toForm(document_: AdminDocument): FormState {
  return {
    title: document_.title,
    description: document_.description ?? '',
    requires_response: document_.requires_response === true,
  };
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="size-9 rounded-lg" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="ml-auto h-4 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
      ))}
    </div>
  );
}

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const request = useAsync(
    () => adminService.documents({ page, per_page: DEFAULT_PER_PAGE }),
    [page],
  );

  /* --- Création / modification ------------------------------------------- */
  const [editing, setEditing] = useState<AdminDocument | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  /* --- Fichier ------------------------------------------------------------ */
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<AdminDocument | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);

  /* --- Affectations ------------------------------------------------------- */
  const [assignTarget, setAssignTarget] = useState<AdminDocument | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [reviewing, setReviewing] = useState<DocumentAssignment | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [approvingId, setApprovingId] = useState<number | null>(null);

  /* --- Suppression -------------------------------------------------------- */
  const [toDelete, setToDelete] = useState<AdminDocument | null>(null);

  const usersRequest = useAsync(
    () => adminService.users({ roles: PROVIDER_ROLES, per_page: PICKER_SIZE }),
    [],
  );

  const assignmentsRequest = useAsync(
    () =>
      assignTarget
        ? adminService.documentAssignments(assignTarget.id)
        : Promise.resolve<DocumentAssignment[]>([]),
    [assignTarget?.id],
  );

  const updateParams = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') params.delete(key);
      else params.set(key, value);
    }

    if (!('page' in changes)) params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const goToPage = (next: number) =>
    updateParams({ page: next <= 1 ? null : String(next) });

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (document_: AdminDocument) => {
    setEditing(document_);
    setForm(toForm(document_));
    setFormErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    setFormErrors({});
    setIsSaving(true);

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      requires_response: form.requires_response,
    };

    try {
      if (editing) {
        await adminService.updateDocument(editing.id, payload);
        notify.success('Document mis à jour.');
      } else {
        const created = await adminService.createDocument(payload);
        notify.success('Document créé.', {
          description: 'Ajoutez maintenant le fichier à transmettre.',
        });
        // Le fichier s'envoie sur une route séparée : on enchaîne directement.
        setUploadTarget(created);
        window.setTimeout(() => fileInput.current?.click(), 0);
      }

      setIsFormOpen(false);
      await request.reload();
    } catch (cause) {
      setFormErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le document n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  const pickFile = (document_: AdminDocument) => {
    setUploadTarget(document_);
    fileInput.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : rechoisir le même fichier après un échec
    // doit redéclencher l'événement.
    event.target.value = '';

    const target = uploadTarget;
    setUploadTarget(null);
    if (!file || !target) return;

    if (file.size > FILE_MAX_BYTES) {
      notify.error('Fichier trop volumineux (5 Mo maximum).');
      return;
    }

    setUploadingId(target.id);

    try {
      await adminService.uploadDocumentFile(target.id, file);
      await request.reload();
      notify.success('Fichier attaché.');
    } catch (cause) {
      notify.apiError(cause, "Le fichier n'a pas pu être envoyé.");
    } finally {
      setUploadingId(null);
    }
  };

  const openAssign = (document_: AdminDocument) => {
    setSelectedUsers([]);
    setUserSearch('');
    setAssignTarget(document_);
  };

  const toggleUser = (userId: number) =>
    setSelectedUsers((previous) =>
      previous.includes(userId)
        ? previous.filter((current) => current !== userId)
        : [...previous, userId],
    );

  const handleAssign = async () => {
    if (!assignTarget || selectedUsers.length === 0 || isAssigning) return;

    setIsAssigning(true);

    try {
      await adminService.assignDocument(assignTarget.id, selectedUsers);
      setSelectedUsers([]);
      await assignmentsRequest.reload();
      await request.reload();
      notify.success('Document affecté.');
    } catch (cause) {
      notify.apiError(cause, "L'affectation n'a pas pu être enregistrée.");
    } finally {
      setIsAssigning(false);
    }
  };

  const handleApprove = async (assignment: DocumentAssignment) => {
    setApprovingId(assignment.id);

    try {
      await adminService.approveAssignment(assignment.id);
      await assignmentsRequest.reload();
      notify.success('Réponse approuvée.');
    } catch (cause) {
      notify.apiError(cause, "La réponse n'a pas pu être approuvée.");
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async () => {
    if (!reviewing) return;

    await adminService.rejectAssignment(reviewing.id, rejectionReason.trim());
    notify.success('Réponse rejetée.');

    setReviewing(null);
    setRejectionReason('');
    await assignmentsRequest.reload();
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    await adminService.deleteDocument(toDelete.id);
    notify.success('Document supprimé.');

    setToDelete(null);
    await request.reload();
  };

  const documents = request.data?.data ?? [];
  const assignments = assignmentsRequest.data ?? [];

  const assignedIds = new Set(assignments.map((assignment) => assignment.user_id));

  const pickerUsers = (usersRequest.data?.data ?? []).filter((user) => {
    if (assignedIds.has(user.id)) return false;
    if (!userSearch.trim()) return true;

    const needle = userSearch.trim().toLowerCase();
    return (
      fullName(user).toLowerCase().includes(needle) ||
      user.email.toLowerCase().includes(needle)
    );
  });

  const isFormValid = form.title.trim() !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          request.data ? (
            <Badge variant="secondary">{request.data.total} document(s)</Badge>
          ) : null
        }
        title="Documents"
        description="Contrats, attestations et pièces à transmettre aux comptes concernés."
        actions={
          <Button onClick={openCreate}>
            <PlusIcon />
            Nouveau document
          </Button>
        }
      />

      {/* Entrée fichier partagée par toutes les lignes. */}
      <input
        ref={fileInput}
        type="file"
        accept={FILE_ACCEPT}
        hidden
        onChange={(event) => void handleFileChange(event)}
      />

      {request.isLoading ? (
        <TableSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={FileTextIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : documents.length === 0 ? (
        <EmptyState
          title="Aucun document"
          description="Déposez un contrat ou une attestation pour pouvoir l'affecter à un compte."
          icon={FileTextIcon}
          action={
            <Button onClick={openCreate}>
              <PlusIcon />
              Nouveau document
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Réponse</TableHead>
                  <TableHead>Fichier</TableHead>
                  <TableHead>Affectations</TableHead>
                  <TableHead>Créé le</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((document_) => {
                  const fileUrl = storageUrl(document_.file_path);

                  return (
                    <TableRow key={document_.id}>
                      <TableCell>
                        <div className="min-w-0">
                          <span className="block truncate font-medium">
                            {document_.title}
                          </span>
                          {document_.description ? (
                            <span className="block max-w-md truncate text-xs text-muted-foreground">
                              {document_.description}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {document_.requires_response ? (
                          <Badge variant="outline">Attendue</Badge>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            Information
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {fileUrl ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            render={
                              <a href={fileUrl} target="_blank" rel="noreferrer" />
                            }
                            nativeButton={false}
                          >
                            <DownloadIcon />
                            Ouvrir
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            Aucun fichier
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {document_.assignments_count ?? 0}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(document_.created_at)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Affecter"
                            onClick={() => openAssign(document_)}
                          >
                            <UsersIcon />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Attacher un fichier"
                            disabled={uploadingId === document_.id}
                            onClick={() => pickFile(document_)}
                          >
                            {uploadingId === document_.id ? (
                              <Spinner />
                            ) : (
                              <PaperclipIcon />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Modifier"
                            onClick={() => openEdit(document_)}
                          >
                            <PencilIcon />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Supprimer"
                            onClick={() => setToDelete(document_)}
                          >
                            <Trash2Icon />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {request.data ? (
            <DataPagination
              currentPage={request.data.current_page}
              lastPage={request.data.last_page}
              total={request.data.total}
              from={request.data.from}
              to={request.data.to}
              onPageChange={goToPage}
              disabled={request.isRefreshing}
              itemLabel="documents"
            />
          ) : null}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Création / modification                                           */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>
                {editing ? 'Modifier le document' : 'Nouveau document'}
              </DialogTitle>
              <DialogDescription>
                {editing
                  ? 'Le fichier se remplace depuis la liste, avec le bouton trombone.'
                  : 'Le fichier sera demandé juste après la création.'}
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <FieldGroup>
                <FormField label="Titre" required error={formErrors.title}>
                  {(control) => (
                    <Input
                      {...control}
                      value={form.title}
                      onChange={(event) => update('title')(event.target.value)}
                      placeholder="Contrat de mise à disposition"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField label="Description" error={formErrors.description}>
                  {(control) => (
                    <Textarea
                      {...control}
                      value={form.description}
                      onChange={(event) => update('description')(event.target.value)}
                      rows={3}
                      placeholder="Ce que le destinataire doit en faire."
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField
                  label="Réponse attendue"
                  orientation="horizontal"
                  description="Le destinataire devra renvoyer le document complété."
                  error={formErrors.requires_response}
                >
                  {(control) => (
                    <Switch
                      id={control.id}
                      checked={form.requires_response}
                      onCheckedChange={(checked) =>
                        update('requires_response')(checked)
                      }
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </FieldGroup>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" render={<DialogClose />}>
                Annuler
              </Button>
              <Button type="submit" disabled={!isFormValid || isSaving}>
                {isSaving ? <Spinner /> : null}
                {editing ? 'Enregistrer' : 'Créer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Affectations                                                      */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={assignTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Affectations</DialogTitle>
            <DialogDescription>{assignTarget?.title}</DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-5 overflow-y-auto py-4">
            {/* Comptes déjà destinataires ---------------------------------- */}
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Destinataires</h3>

              {assignmentsRequest.isLoading ? (
                <Skeleton className="h-24" />
              ) : assignments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Ce document n'a encore été transmis à personne.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {assignments.map((assignment) => {
                    const responseUrl = storageUrl(assignment.response_file_path);

                    return (
                      <li key={assignment.id} className="space-y-2 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-medium">
                              {assignment.user
                                ? fullName(assignment.user)
                                : `Compte #${assignment.user_id}`}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {assignment.responded_at
                                ? `Répondu le ${formatDateTime(assignment.responded_at)}`
                                : `Affecté le ${formatDate(assignment.created_at)}`}
                            </span>
                          </div>
                          <StatusBadge kind="document" status={assignment.status} />
                        </div>

                        {assignment.response_notes ? (
                          <p className="rounded-md bg-muted/50 p-2 text-xs">
                            {assignment.response_notes}
                          </p>
                        ) : null}

                        {assignment.rejection_reason ? (
                          <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                            {assignment.rejection_reason}
                          </p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2">
                          {responseUrl ? (
                            <Button
                              variant="outline"
                              size="sm"
                              render={
                                <a
                                  href={responseUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                />
                              }
                              nativeButton={false}
                            >
                              <DownloadIcon />
                              Réponse
                            </Button>
                          ) : null}

                          {assignment.status === 'submitted' ? (
                            <>
                              <Button
                                size="sm"
                                disabled={approvingId === assignment.id}
                                onClick={() => void handleApprove(assignment)}
                              >
                                {approvingId === assignment.id ? (
                                  <Spinner />
                                ) : (
                                  <CheckIcon />
                                )}
                                Approuver
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setRejectionReason('');
                                  setReviewing(assignment);
                                }}
                              >
                                <XIcon />
                                Rejeter
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <Separator />

            {/* Nouveaux destinataires -------------------------------------- */}
            <section className="space-y-3">
              <h3 className="text-sm font-medium">Ajouter des destinataires</h3>

              <Input
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Filtrer par nom ou e-mail"
                aria-label="Filtrer les comptes"
              />

              {usersRequest.isLoading ? (
                <Skeleton className="h-40" />
              ) : pickerUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucun compte disponible pour ce filtre.
                </p>
              ) : (
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-2">
                  {pickerUsers.map((user) => (
                    <label
                      key={user.id}
                      htmlFor={`assign-user-${user.id}`}
                      className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-muted/60"
                    >
                      <Checkbox
                        id={`assign-user-${user.id}`}
                        checked={selectedUsers.includes(user.id)}
                        onCheckedChange={() => toggleUser(user.id)}
                        disabled={isAssigning}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm">
                          {fullName(user)}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Les 100 comptes les plus récents sont proposés ici.
              </p>
            </section>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" render={<DialogClose />}>
              Fermer
            </Button>
            <Button
              disabled={selectedUsers.length === 0 || isAssigning}
              onClick={() => void handleAssign()}
            >
              {isAssigning ? <Spinner /> : <SendIcon />}
              Affecter ({selectedUsers.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Rejet d'une réponse                                               */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={reviewing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReviewing(null);
            setRejectionReason('');
          }
        }}
        title="Rejeter cette réponse ?"
        description="Le motif sera transmis au destinataire, qui pourra renvoyer son document."
        confirmLabel="Rejeter"
        destructive
        icon={XIcon}
        confirmDisabled={rejectionReason.trim().length < MIN_REASON_LENGTH}
        onConfirm={handleReject}
      >
        <FormField
          label="Motif du rejet"
          required
          description={`Au moins ${MIN_REASON_LENGTH} caractères.`}
        >
          {(control) => (
            <Textarea
              {...control}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              rows={3}
              placeholder="Document illisible, signature manquante…"
            />
          )}
        </FormField>
      </ConfirmDialog>

      {/* ------------------------------------------------------------------ */}
      {/* Suppression                                                       */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Supprimer ce document ?"
        description={
          toDelete
            ? `« ${toDelete.title} » et ses affectations seront supprimés.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default DocumentsPage;
