/**
 * Documents administratifs assignés au fournisseur.
 *
 * L'administration publie un document (contrat, attestation, formulaire) et
 * l'assigne à des fournisseurs. Le fournisseur le télécharge et, quand une
 * réponse est demandée, renvoie une note et/ou un fichier.
 *
 * ⚠️ Deux routes de réponse distinctes côté backend, et non une seule
 * multipart :
 *   — `POST /v1/provider/documents/{assignment}/respond` pour la note ;
 *   — `POST /v1/provider/documents/{assignment}/respond/file` pour le fichier.
 * Quand le fournisseur remplit les deux, la note part d'abord (elle porte le
 * sens), puis le fichier. Si le fichier échoue, la note est déjà enregistrée :
 * on le dit plutôt que de laisser croire à un échec complet.
 *
 * ⚠️ `GET /v1/provider/documents` renvoie un paginator brut mais n'accepte
 * aucun paramètre de page : la pagination n'est donc pas exposée ici.
 *
 * ⚠️ Nommage aligné sur la base : le statut initial est `sent` (et non
 * `pending`) et le champ de note `response_notes`, au pluriel. L'API valide sur
 * ces noms exacts.
 */

import { useState } from 'react';
import {
  AlertTriangleIcon,
  BadgeCheckIcon,
  DownloadIcon,
  FileTextIcon,
  InboxIcon,
  PaperclipIcon,
  SendIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import { DOCUMENT_RESPONSE_FILE_RULES } from '@/lib/constants';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { notify } from '@/lib/notify';
import { providerService } from '@/services/provider.service';
import type { DocumentAssignment } from '@/types/models';

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="space-y-3 rounded-xl border bg-card p-5">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-3 w-full max-w-md" />
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/**
 * Une réponse est-elle attendue sur ce document ?
 *
 * `requires_response` est absent quand la relation `document` n'est pas
 * chargée : on suppose alors qu'une réponse est attendue plutôt que de masquer
 * le bouton — mieux vaut une action inutile qu'un fournisseur bloqué.
 */
function expectsResponse(assignment: DocumentAssignment): boolean {
  return assignment.document?.requires_response !== false;
}

export function DocumentsPage() {
  const request = useAsync(() => providerService.documents(), []);
  const assignments = request.data?.data ?? [];

  /* Réponse -------------------------------------------------------------- */
  const [responding, setResponding] = useState<DocumentAssignment | null>(null);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSending, setIsSending] = useState(false);

  const openResponse = (assignment: DocumentAssignment) => {
    setResponding(assignment);
    setNote(assignment.response_notes ?? '');
    setFile(null);
    setFieldErrors({});
  };

  const closeResponse = () => {
    setResponding(null);
    setNote('');
    setFile(null);
    setFieldErrors({});
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!selected) return;

    if (selected.size > DOCUMENT_RESPONSE_FILE_RULES.maxSizeBytes) {
      notify.error(
        `Fichier trop volumineux (${formatFileSize(DOCUMENT_RESPONSE_FILE_RULES.maxSizeBytes)} maximum).`,
      );
      return;
    }

    setFile(selected);
  };

  const handleSend = async () => {
    if (!responding) return;

    const trimmed = note.trim();
    if (trimmed === '' && !file) return;

    setFieldErrors({});
    setIsSending(true);

    try {
      // La note d'abord : c'est elle qui porte le sens de la réponse.
      if (trimmed !== '') {
        await providerService.respondToDocument(responding.id, {
          response_notes: trimmed,
        });
      }

      if (file) {
        try {
          await providerService.respondToDocumentWithFile(responding.id, file);
        } catch (cause) {
          // La note est déjà partie : on le précise pour éviter un double envoi.
          notify.apiError(
            cause,
            trimmed !== ''
              ? "Votre note est enregistrée, mais le fichier n'a pas pu être envoyé."
              : "Le fichier n'a pas pu être envoyé.",
          );
          await request.reload();
          return;
        }
      }

      notify.success('Réponse transmise à BCEF.');
      closeResponse();
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "La réponse n'a pas pu être transmise.");
    } finally {
      setIsSending(false);
    }
  };

  // `sent` est l'état posé par l'API à l'affectation : le document est arrivé,
  // la réponse reste à déposer. Les rejets ont leur propre alerte, sans quoi ils
  // seraient comptés deux fois.
  const pendingCount = assignments.filter(
    (assignment) => assignment.status === 'sent' && expectsResponse(assignment),
  ).length;
  const rejectedCount = assignments.filter(
    (assignment) => assignment.status === 'rejected',
  ).length;

  const canSend = note.trim() !== '' || file !== null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents administratifs"
        description="Les pièces que BCEF vous transmet, et les réponses attendues de votre part."
      />

      {pendingCount > 0 ? (
        <Alert>
          <FileTextIcon />
          <AlertTitle>
            {pendingCount} document{pendingCount > 1 ? 's' : ''} en attente de
            votre réponse
          </AlertTitle>
          <AlertDescription>
            Téléchargez la pièce, puis renvoyez votre réponse depuis la carte
            correspondante.
          </AlertDescription>
        </Alert>
      ) : null}

      {rejectedCount > 0 ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>
            {rejectedCount} réponse{rejectedCount > 1 ? 's' : ''} rejetée
            {rejectedCount > 1 ? 's' : ''}
          </AlertTitle>
          <AlertDescription>
            Le motif est indiqué sur la carte. Corrigez et renvoyez votre
            réponse.
          </AlertDescription>
        </Alert>
      ) : null}

      {request.isLoading ? (
        <ListSkeleton />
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
      ) : assignments.length === 0 ? (
        <EmptyState
          title="Aucun document"
          description="BCEF ne vous a transmis aucune pièce administrative pour le moment. Vous serez notifié dès qu'un document vous sera assigné."
          icon={InboxIcon}
        />
      ) : (
        <ul className="space-y-3">
          {assignments.map((assignment) => {
            const documentUrl = assignment.document?.file_path
              ? storageUrl(assignment.document.file_path)
              : null;
            const responseUrl = assignment.response_file_path
              ? storageUrl(assignment.response_file_path)
              : null;
            const needsResponse =
              expectsResponse(assignment) &&
              (assignment.status === 'sent' || assignment.status === 'rejected');

            return (
              <li
                key={assignment.id}
                className="space-y-4 rounded-xl border bg-card p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-56 space-y-1">
                    <h2 className="font-heading text-sm font-semibold">
                      {assignment.document?.title ?? 'Document sans titre'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Assigné le {formatDateTime(assignment.created_at)}
                      {assignment.responded_at
                        ? ` • répondu le ${formatDateTime(assignment.responded_at)}`
                        : ''}
                    </p>
                  </div>
                  {/* Un document informatif reste à `sent` indéfiniment : le
                      badge de workflow y annoncerait une réponse attendue qui
                      ne viendra jamais. */}
                  {expectsResponse(assignment) ? (
                    <StatusBadge kind="document" status={assignment.status} withDot />
                  ) : (
                    <Badge variant="secondary">Pour information</Badge>
                  )}
                </div>

                {assignment.document?.description ? (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {assignment.document.description}
                  </p>
                ) : null}

                {assignment.status === 'rejected' && assignment.rejection_reason ? (
                  <p className="flex items-start gap-1.5 rounded-lg bg-destructive/8 p-2.5 text-xs leading-relaxed text-destructive">
                    <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                    {assignment.rejection_reason}
                  </p>
                ) : null}

                {assignment.status === 'approved' ? (
                  <p className="flex items-start gap-1.5 rounded-lg bg-success/8 p-2.5 text-xs leading-relaxed text-success">
                    <BadgeCheckIcon className="mt-0.5 size-3.5 shrink-0" />
                    Votre réponse a été approuvée par BCEF.
                  </p>
                ) : null}

                {assignment.response_notes ? (
                  <div className="space-y-1 rounded-lg border border-dashed bg-muted/30 p-3">
                    <p className="text-xs font-medium">Votre réponse</p>
                    <p className="text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                      {assignment.response_notes}
                    </p>
                  </div>
                ) : null}

                <Separator />

                <div className="flex flex-wrap items-center gap-2">
                  {documentUrl ? (
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a href={documentUrl} target="_blank" rel="noreferrer" />
                      }
                    >
                      <DownloadIcon />
                      Télécharger le document
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Aucun fichier joint par l'administration.
                    </span>
                  )}

                  {responseUrl ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a href={responseUrl} target="_blank" rel="noreferrer" />
                      }
                    >
                      <PaperclipIcon />
                      Ma pièce envoyée
                    </Button>
                  ) : null}

                  {needsResponse ? (
                    <Button size="sm" onClick={() => openResponse(assignment)}>
                      <SendIcon />
                      {assignment.status === 'rejected'
                        ? 'Corriger ma réponse'
                        : 'Répondre'}
                    </Button>
                  ) : null}

                  {assignment.status === 'submitted' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openResponse(assignment)}
                    >
                      Modifier ma réponse
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Réponse                                                           */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={responding !== null}
        onOpenChange={(open) => {
          if (!open) closeResponse();
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {responding?.document?.title ?? 'Répondre au document'}
            </DialogTitle>
            <DialogDescription>
              Une note, un fichier, ou les deux. Votre réponse part en examen
              auprès de l'administration.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <FormField
              label="Votre note"
              description="Expliquez votre situation ou confirmez la prise en compte du document (5 caractères minimum)."
              error={fieldErrors.response_notes}
            >
              {(control) => (
                <Textarea
                  {...control}
                  rows={5}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Document signé et retourné, exemplaire joint…"
                  disabled={isSending}
                />
              )}
            </FormField>

            <FormField
              label="Pièce jointe"
              description={`${DOCUMENT_RESPONSE_FILE_RULES.label} — ${formatFileSize(DOCUMENT_RESPONSE_FILE_RULES.maxSizeBytes)} maximum.`}
              error={fieldErrors.file}
            >
              {(control) => (
                <div className="space-y-2">
                  <input
                    {...control}
                    type="file"
                    accept={DOCUMENT_RESPONSE_FILE_RULES.accept}
                    disabled={isSending}
                    onChange={handleFileSelect}
                    className="block w-full cursor-pointer rounded-md border bg-background text-sm file:mr-3 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
                  />
                  {file ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <PaperclipIcon className="size-3.5" />
                      {file.name} — {formatFileSize(file.size)}
                    </p>
                  ) : null}
                </div>
              )}
            </FormField>
          </div>

          <DialogFooter>
            <Button variant="outline" disabled={isSending} onClick={closeResponse}>
              Annuler
            </Button>
            <Button
              disabled={!canSend || isSending}
              onClick={() => void handleSend()}
            >
              <span style={{ display: 'contents' }}>
                {isSending ? <Spinner /> : <SendIcon />}
              </span>
              <span>Transmettre</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default DocumentsPage;
