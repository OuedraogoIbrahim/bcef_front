/**
 * File de modération des annonces.
 *
 * C'est le poste de travail le plus fréquenté de l'administration : chaque
 * annonce déposée par un fournisseur y attend une décision. La validation
 * (`PATCH /v1/admin/listings/{id}/approve`) ne publie pas l'annonce — elle la
 * fait passer en `awaiting_payment` et renvoie le montant des frais dus, que
 * l'on affiche aussitôt pour que l'agent sache quoi annoncer au fournisseur.
 *
 * ⚠️ Le rejet exige un motif de **10 caractères minimum** côté backend : le
 * bouton de confirmation reste désactivé tant que le compte n'est pas atteint,
 * plutôt que de laisser partir une requête vouée au 422.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheckIcon,
  CheckIcon,
  ClockIcon,
  EyeIcon,
  ImageOffIcon,
  InboxIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { storageUrl } from '@/lib/api-client';
import { CATEGORY_TYPE_LABEL } from '@/lib/constants';
import {
  formatPrice,
  formatPriceWithPeriod,
  formatRelativeDate,
  fullName,
  truncate,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { Listing } from '@/types/models';

const PER_PAGE = 10;
const MIN_REASON_LENGTH = 10;

/** Vignette de l'image principale, avec repli explicite si l'annonce n'en a pas. */
function Thumbnail({ listing }: { listing: Listing }) {
  const primary =
    listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
  const source = storageUrl(primary?.image_path);

  if (!source) {
    return (
      <div className="flex size-20 shrink-0 items-center justify-center rounded-lg border border-dashed bg-muted/40 text-muted-foreground">
        <ImageOffIcon className="size-4" />
      </div>
    );
  }

  return (
    <img
      src={source}
      alt=""
      loading="lazy"
      className="size-20 shrink-0 rounded-lg border object-cover"
    />
  );
}

function QueueSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="flex gap-4 rounded-xl border bg-card p-4">
          <Skeleton className="size-20 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ModerationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const request = useAsync(
    () =>
      adminService.listings({
        status: 'pending_validation',
        page,
        per_page: PER_PAGE,
      }),
    [page],
  );

  const [approving, setApproving] = useState<Listing | null>(null);
  const [rejecting, setRejecting] = useState<Listing | null>(null);
  const [reason, setReason] = useState('');

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    setSearchParams(params, { replace: true });
  };

  const handleApprove = async () => {
    if (!approving) return;

    const response = await adminService.approveListing(approving.id);
    const fee = response.data?.publication_fee;

    notify.success('Annonce validée.', {
      description: fee
        ? `Frais de publication à régler par le fournisseur : ${formatPrice(fee)}.`
        : 'Le fournisseur peut désormais régler ses frais de publication.',
    });

    setApproving(null);
    await request.reload();
  };

  const handleReject = async () => {
    if (!rejecting) return;

    await adminService.rejectListing(rejecting.id, reason.trim());
    notify.success('Annonce rejetée.', {
      description: 'Le motif est visible par le fournisseur, qui peut corriger et redéposer.',
    });

    setRejecting(null);
    setReason('');
    await request.reload();
  };

  const listings = request.data?.data ?? [];
  const total = request.data?.total ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          total > 0 ? (
            <Badge variant="secondary" className="gap-1.5">
              <ClockIcon className="size-3" />
              {total} en attente
            </Badge>
          ) : null
        }
        title="Annonces à valider"
        description="Vérifiez le contenu, le prix et les photos avant diffusion. La validation déclenche les frais de publication."
        actions={
          <Button variant="outline" render={<Link to={paths.adminListings} />}>
            Toutes les annonces
          </Button>
        }
      />

      <Alert>
        <BadgeCheckIcon />
        <AlertTitle>Ce que valide un « oui »</AlertTitle>
        <AlertDescription>
          L'annonce passe en « paiement requis » : elle n'est visible du public
          qu'une fois les frais de publication réglés et confirmés.
        </AlertDescription>
      </Alert>

      {request.isLoading ? (
        <QueueSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={InboxIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : listings.length === 0 ? (
        <EmptyState
          title="File vide"
          description="Aucune annonce n'attend de validation. Les nouveaux dépôts apparaîtront ici automatiquement."
          icon={InboxIcon}
          action={
            <Button variant="outline" render={<Link to={paths.adminListings} />}>
              Voir toutes les annonces
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {listings.map((listing) => (
            <article
              key={listing.id}
              className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row"
            >
              <Thumbnail listing={listing} />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={paths.adminListing(listing.id)}
                    className="font-heading text-sm font-semibold hover:underline"
                  >
                    {listing.title}
                  </Link>
                  {listing.category ? (
                    <Badge variant="outline" className="text-[0.7rem]">
                      {listing.category.name} ·{' '}
                      {CATEGORY_TYPE_LABEL[listing.category.type]}
                    </Badge>
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {truncate(listing.description, 220)}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {formatPriceWithPeriod(listing.price, listing.price_period)}
                  </span>
                  {listing.user ? (
                    <Link
                      to={paths.adminUser(listing.user.id)}
                      className="hover:underline"
                    >
                      {listing.user.company?.company_name ?? fullName(listing.user)}
                    </Link>
                  ) : null}
                  <span>{listing.images?.length ?? 0} photo(s)</span>
                  <span>Déposée {formatRelativeDate(listing.created_at)}</span>
                </div>

                {listing.origin || listing.destination ? (
                  <p className="text-xs text-muted-foreground">
                    Trajet : {listing.origin ?? '—'} → {listing.destination ?? '—'}
                    {listing.cargo_type ? ` · ${listing.cargo_type}` : ''}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  render={<Link to={paths.adminListing(listing.id)} />}
                >
                  <EyeIcon />
                  Examiner
                </Button>
                <Button
                  size="sm"
                  className="flex-1 sm:flex-none"
                  onClick={() => setApproving(listing)}
                >
                  <CheckIcon />
                  Valider
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={() => {
                    setReason('');
                    setRejecting(listing);
                  }}
                >
                  <XIcon />
                  Rejeter
                </Button>
              </div>
            </article>
          ))}

          {request.data ? (
            <DataPagination
              currentPage={request.data.current_page}
              lastPage={request.data.last_page}
              total={request.data.total}
              from={request.data.from}
              to={request.data.to}
              onPageChange={goToPage}
              disabled={request.isRefreshing}
              itemLabel="annonces"
            />
          ) : null}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Validation                                                          */}
      {/* -------------------------------------------------------------------- */}
      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => {
          if (!open) setApproving(null);
        }}
        title="Valider cette annonce ?"
        description={
          approving
            ? `« ${approving.title} » passera en attente de paiement. Le fournisseur sera invité à régler ses frais de publication pour être diffusé.`
            : undefined
        }
        confirmLabel="Valider l'annonce"
        icon={CheckIcon}
        onConfirm={handleApprove}
      />

      {/* -------------------------------------------------------------------- */}
      {/* Rejet — motif obligatoire, 10 caractères minimum                    */}
      {/* -------------------------------------------------------------------- */}
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setReason('');
          }
        }}
        title="Rejeter cette annonce ?"
        description={
          rejecting
            ? `Expliquez au fournisseur ce qui empêche la diffusion de « ${rejecting.title} ». Le motif lui est transmis tel quel.`
            : undefined
        }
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
            placeholder="Ex. : les photos ne montrent pas le véhicule annoncé, merci d'ajouter des vues extérieures nettes."
            aria-label="Motif du rejet"
          />
          <p className="text-xs text-muted-foreground">
            {reason.trim().length < MIN_REASON_LENGTH
              ? `Encore ${MIN_REASON_LENGTH - reason.trim().length} caractère(s) — le motif doit être compréhensible.`
              : 'Motif transmis au fournisseur.'}
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default ModerationPage;
