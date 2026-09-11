/**
 * Vérification des pièces d'identité (KYC).
 *
 * Le contrôle est visuel : l'agent compare le recto/verso déposé avec le nom et
 * le numéro déclarés, puis approuve ou rejette. Les deux actions sont des
 * `PATCH /v1/admin/kyc/{id}/approve|reject`, et l'approbation bascule
 * `is_identity_verified` sur le compte concerné.
 *
 * ⚠️ Le motif de rejet exige **10 caractères minimum** côté backend.
 * ⚠️ Les fichiers peuvent être des PDF (le backend accepte images + PDF) : on
 * n'affiche une vignette que pour les images, et un lien pour le reste.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckIcon,
  ExternalLinkIcon,
  FileTextIcon,
  IdCardIcon,
  ShieldCheckIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { storageUrl } from '@/lib/api-client';
import { IDENTITY_DOCUMENT_TYPE_LABEL, IDENTITY_STATUS_META } from '@/lib/constants';
import { formatPhone, formatRelativeDate, fullName } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { IdentityDocument, IdentityDocumentStatus } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const PER_PAGE = 10;
const MIN_REASON_LENGTH = 10;

const STATUS_OPTIONS: SelectOption<IdentityDocumentStatus>[] = (
  Object.keys(IDENTITY_STATUS_META) as IdentityDocumentStatus[]
).map((value) => ({
  value,
  label: IDENTITY_STATUS_META[value].label,
  description: IDENTITY_STATUS_META[value].description,
}));

/** Vrai si le chemin pointe vers un PDF plutôt qu'une image affichable. */
function isPdf(path?: string | null): boolean {
  return typeof path === 'string' && path.toLowerCase().endsWith('.pdf');
}

/** Aperçu d'une face de la pièce : vignette cliquable, ou lien si c'est un PDF. */
function FacePreview({
  label,
  path,
}: {
  label: string;
  path?: string | null;
}) {
  const source = storageUrl(path);

  if (!source) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="flex h-28 items-center justify-center rounded-lg border border-dashed bg-muted/40 text-xs text-muted-foreground">
          Non fourni
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      {isPdf(path) ? (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-lg border bg-muted/30 text-xs font-medium transition-colors hover:bg-muted"
        >
          <FileTextIcon className="size-5 text-muted-foreground" />
          Ouvrir le PDF
        </a>
      ) : (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className="group relative block h-28 overflow-hidden rounded-lg border"
        >
          <img
            src={source}
            alt={label}
            loading="lazy"
            className="size-full object-cover transition-transform group-hover:scale-105"
          />
          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-background/90 p-1 text-muted-foreground">
            <ExternalLinkIcon className="size-3" />
          </span>
        </a>
      )}
    </div>
  );
}

function KycSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="space-y-4 rounded-xl border bg-card p-5">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-28 rounded-lg" />
            <Skeleton className="h-28 rounded-lg" />
          </div>
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

export function KycPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as IdentityDocumentStatus)
    : null;

  /** Par défaut, la page ouvre sur la file d'attente : c'est là qu'est le travail. */
  const effectiveStatus = status ?? 'pending';

  const request = useAsync(
    () =>
      adminService.kycDocuments({
        page,
        per_page: PER_PAGE,
        status: effectiveStatus,
      }),
    [page, effectiveStatus],
  );

  const [approving, setApproving] = useState<IdentityDocument | null>(null);
  const [rejecting, setRejecting] = useState<IdentityDocument | null>(null);
  const [reason, setReason] = useState('');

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

  const handleApprove = async () => {
    if (!approving) return;

    await adminService.approveKyc(approving.id);
    notify.success('Pièce approuvée.', {
      description: 'Le compte est désormais marqué comme vérifié.',
    });

    setApproving(null);
    await request.reload();
  };

  const handleReject = async () => {
    if (!rejecting) return;

    await adminService.rejectKyc(rejecting.id, reason.trim());
    notify.success('Pièce rejetée.', {
      description: 'Le titulaire est invité à déposer une nouvelle pièce.',
    });

    setRejecting(null);
    setReason('');
    await request.reload();
  };

  const documents = request.data?.data ?? [];
  const total = request.data?.total ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          effectiveStatus === 'pending' && total > 0 ? (
            <Badge variant="secondary">{total} à vérifier</Badge>
          ) : null
        }
        title="Pièces d'identité"
        description="Comparez la pièce déposée aux informations déclarées avant de marquer un compte comme vérifié."
        actions={
          <div className="w-52">
            <SearchableSelect<IdentityDocumentStatus>
              options={STATUS_OPTIONS}
              value={effectiveStatus}
              onValueChange={(next) => updateParams({ status: next })}
              placeholder="En attente"
              emptyMessage="Aucun statut."
              aria-label="Filtrer par statut"
            />
          </div>
        }
      />

      {request.isLoading ? (
        <KycSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={IdCardIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : documents.length === 0 ? (
        <EmptyState
          title={
            effectiveStatus === 'pending'
              ? 'Aucune pièce en attente'
              : 'Aucune pièce dans cet état'
          }
          description={
            effectiveStatus === 'pending'
              ? "Les dépôts des fournisseurs et des clients apparaissent ici dès qu'ils sont soumis."
              : 'Changez de statut pour consulter les autres dossiers.'
          }
          icon={ShieldCheckIcon}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {documents.map((document_) => (
              <article
                key={document_.id}
                className="space-y-4 rounded-xl border bg-card p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    {document_.user ? (
                      <Link
                        to={paths.adminUser(document_.user.id)}
                        className="font-heading text-sm font-semibold hover:underline"
                      >
                        {fullName(document_.user)}
                      </Link>
                    ) : (
                      <p className="font-heading text-sm font-semibold">
                        Compte #{document_.user_id}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {document_.user?.email ?? '—'}
                      {document_.user?.phone
                        ? ` · ${formatPhone(document_.user.phone)}`
                        : ''}
                    </p>
                  </div>
                  <StatusBadge kind="identity" status={document_.status} withDot />
                </div>

                <Separator />

                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Type de pièce</dt>
                    <dd className="text-sm font-medium">
                      {IDENTITY_DOCUMENT_TYPE_LABEL[document_.document_type] ??
                        document_.document_type}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Numéro déclaré</dt>
                    <dd className="font-mono text-sm font-medium">
                      {document_.document_number ?? '—'}
                    </dd>
                  </div>
                </dl>

                <div className="grid grid-cols-2 gap-3">
                  <FacePreview label="Recto" path={document_.front_file_path} />
                  <FacePreview label="Verso" path={document_.back_file_path} />
                </div>

                {document_.status === 'rejected' && document_.rejection_reason ? (
                  <p className="rounded-lg border border-dashed bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">
                      Motif du rejet :{' '}
                    </span>
                    {document_.rejection_reason}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    {document_.verified_at
                      ? `Traitée ${formatRelativeDate(document_.verified_at)}`
                      : `Déposée ${formatRelativeDate(document_.created_at)}`}
                  </p>

                  {document_.status === 'pending' ? (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setApproving(document_)}>
                        <CheckIcon />
                        Approuver
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReason('');
                          setRejecting(document_);
                        }}
                      >
                        <XIcon />
                        Rejeter
                      </Button>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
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
              itemLabel="pièces"
            />
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => {
          if (!open) setApproving(null);
        }}
        title="Approuver cette pièce ?"
        description={
          approving?.user
            ? `Le compte de ${fullName(approving.user)} sera marqué comme vérifié.`
            : 'Le compte concerné sera marqué comme vérifié.'
        }
        confirmLabel="Approuver"
        icon={ShieldCheckIcon}
        onConfirm={handleApprove}
      />

      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setReason('');
          }
        }}
        title="Rejeter cette pièce ?"
        description="Indiquez ce qui empêche la validation : le titulaire devra déposer une nouvelle pièce."
        confirmLabel="Rejeter"
        destructive
        icon={XIcon}
        confirmDisabled={reason.trim().length < MIN_REASON_LENGTH}
        onConfirm={handleReject}
      >
        <div className="space-y-1.5">
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={4}
            placeholder="Ex. : le verso est illisible, merci de reprendre la photo en pleine lumière."
            aria-label="Motif du rejet"
          />
          <p className="text-xs text-muted-foreground">
            {reason.trim().length < MIN_REASON_LENGTH
              ? `Encore ${MIN_REASON_LENGTH - reason.trim().length} caractère(s).`
              : 'Motif transmis au titulaire du compte.'}
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default KycPage;
