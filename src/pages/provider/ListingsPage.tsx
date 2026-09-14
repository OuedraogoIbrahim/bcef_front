/**
 * Liste des annonces du fournisseur.
 *
 * Filtres et page vivent dans l'URL : le bandeau du tableau de bord y renvoie
 * avec `?status=awaiting_payment`, et un lien partagé au support retombe sur la
 * même vue.
 *
 * Le paiement des frais de publication se déclenche depuis cette page — c'est
 * là que le fournisseur voit d'un coup les annonces validées qui l'attendent.
 * L'initiation traite le mode passerelle (redirection) et le mode manuel
 * (instructions affichées dans une modale) : convention backend n° 3.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  WalletIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { OrangeMoneyGatewayForm } from '@/components/shared/orange-money-gateway-form';
import { PageHeader } from '@/components/shared/page-header';
import { PaymentInstructions } from '@/components/shared/payment-instructions';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { storageUrl } from '@/lib/api-client';
import { LISTING_STATUS_META, LISTING_STATUS_ORDER } from '@/lib/constants';
import { formatDate, formatPrice, formatPriceWithPeriod } from '@/lib/format';
import { notify } from '@/lib/notify';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { providerService } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { Listing, ListingStatus, PaymentInitiation } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const PER_PAGE = 12;

/** Statuts proposés au filtre, dans l'ordre où ils comptent pour un vendeur. */
const STATUS_OPTIONS: SelectOption<ListingStatus>[] = LISTING_STATUS_ORDER.map(
  (status) => ({
    value: status,
    label: LISTING_STATUS_META[status].label,
    description: LISTING_STATUS_META[status].description,
  }),
);

/** Vignette de l'annonce, ou une pastille neutre si aucune photo. */
function Thumbnail({ listing }: { listing: Listing }) {
  const primary =
    listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
  const url = primary ? storageUrl(primary.image_path) : null;

  if (!url) {
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <PackageIcon className="size-5" />
      </span>
    );
  }

  return (
    <img
      src={url}
      alt=""
      className="size-14 shrink-0 rounded-lg object-cover"
      loading="lazy"
    />
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex gap-4 rounded-xl border bg-card p-4">
          <Skeleton className="size-14 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as ListingStatus)
    : null;
  const search = searchParams.get('q') ?? '';

  /** Saisie locale : la requête ne partira qu'à la validation du champ. */
  const [searchDraft, setSearchDraft] = useState(search);

  const request = useAsync(
    () =>
      providerService.listings({
        page,
        per_page: PER_PAGE,
        status: status ?? undefined,
        search: search || undefined,
      }),
    [page, status, search],
  );

  const { user } = useAuth();

  /* Paiement des frais ---------------------------------------------------- */
  const [payingId, setPayingId] = useState<number | null>(null);
  const [initiation, setInitiation] = useState<PaymentInitiation | null>(null);
  const [paidListing, setPaidListing] = useState<Listing | null>(null);
  const [isGatewaySubmitting, setIsGatewaySubmitting] = useState(false);

  /* Suppression ----------------------------------------------------------- */
  const [toDelete, setToDelete] = useState<Listing | null>(null);

  const listings = request.data?.data ?? [];

  /** Écrit les filtres dans l'URL en remettant la pagination à zéro. */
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

  /**
   * Règle les frais d'une annonce validée (manuel ou Orange Money direct).
   */
  const handlePay = async (listing: Listing) => {
    setPayingId(listing.id);

    try {
      const result = await providerService.payPublicationFee(listing.id);
      setInitiation(result);
      setPaidListing(listing);
    } catch (cause) {
      notify.apiError(cause, "Le paiement n'a pas pu être initié.");
    } finally {
      setPayingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    try {
      await providerService.deleteListing(toDelete.id);
      notify.success('Annonce supprimée.');
      setToDelete(null);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'annonce n'a pas pu être supprimée.");
    }
  };

  const hasFilters = status !== null || search !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes annonces"
        description="Chaque annonce passe en validation, puis en paiement des frais avant d'être diffusée."
        actions={
          <Button render={<Link to={paths.providerListingNew} />}>
            <PlusIcon />
            Nouvelle annonce
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <form
          className="flex min-w-56 flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            updateParams({ q: searchDraft.trim() || null });
          }}
        >
          <Input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Rechercher un titre…"
            aria-label="Rechercher dans mes annonces"
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
            <SearchIcon />
          </Button>
        </form>

        <div className="w-52">
          <SearchableSelect<ListingStatus>
            options={STATUS_OPTIONS}
            value={status}
            onValueChange={(next) => updateParams({ status: next })}
            placeholder="Tous les statuts"
            emptyMessage="Aucun statut."
            clearable
            aria-label="Filtrer par statut"
          />
        </div>

        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchDraft('');
              updateParams({ status: null, q: null });
            }}
          >
            <XIcon />
            Réinitialiser
          </Button>
        ) : null}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Liste                                                             */}
      {/* ------------------------------------------------------------------ */}
      {request.isLoading ? (
        <ListSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={PackageIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : listings.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'Aucune annonce ne correspond' : 'Aucune annonce'}
          description={
            hasFilters
              ? 'Modifiez le statut ou la recherche pour élargir les résultats.'
              : 'Déposez votre première annonce : validation par BCEF, règlement des frais, puis diffusion.'
          }
          icon={PackageIcon}
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchDraft('');
                  updateParams({ status: null, q: null });
                }}
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button render={<Link to={paths.providerListingNew} />}>
                <PlusIcon />
                Créer une annonce
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {listings.map((listing) => (
              <li
                key={listing.id}
                className="flex flex-wrap gap-4 rounded-xl border bg-card p-4"
              >
                <Thumbnail listing={listing} />

                <div className="min-w-56 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Link
                      to={paths.providerListing(listing.id)}
                      className="font-heading text-sm font-semibold hover:underline"
                    >
                      {listing.title}
                    </Link>
                    <StatusBadge kind="listing" status={listing.status} withDot />
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {listing.category?.name ?? 'Catégorie inconnue'} •{' '}
                    {formatPriceWithPeriod(listing.price, listing.price_period)}
                    {listing.created_at
                      ? ` • déposée le ${formatDate(listing.created_at)}`
                      : ''}
                  </p>

                  {listing.status === 'rejected' && listing.rejection_reason ? (
                    <p className="flex items-start gap-1.5 rounded-lg bg-destructive/8 p-2.5 text-xs leading-relaxed text-destructive">
                      <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                      {listing.rejection_reason}
                    </p>
                  ) : null}

                  {listing.status === 'awaiting_payment' ? (
                    <p className="text-xs text-muted-foreground">
                      Frais de publication :{' '}
                      <span className="font-medium text-foreground">
                        {listing.publication_fee
                          ? formatPrice(listing.publication_fee)
                          : 'communiqués au règlement'}
                      </span>
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {listing.status === 'awaiting_payment' ? (
                      <Button
                        size="sm"
                        disabled={payingId === listing.id}
                        onClick={() => void handlePay(listing)}
                      >
                        <span style={{ display: 'contents' }}>
                          {payingId === listing.id ? <Spinner /> : <WalletIcon />}
                        </span>
                        <span>Régler les frais</span>
                      </Button>
                    ) : null}

                    {listing.status === 'draft' || listing.status === 'rejected' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link to={paths.providerListingEdit(listing.id)} />}
                      >
                        <PencilIcon />
                        Modifier
                      </Button>
                    ) : null}

                    <Button
                      variant="ghost"
                      size="sm"
                      render={<Link to={paths.providerListing(listing.id)} />}
                    >
                      Détails
                    </Button>

                    {listing.status === 'published' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        nativeButton={false}
                        render={
                          <a
                            href={paths.listing(listing.id)}
                            target="_blank"
                            rel="noreferrer"
                          />
                        }
                      >
                        <ExternalLinkIcon />
                        Voir en ligne
                      </Button>
                    ) : null}

                    {listing.status === 'draft' || listing.status === 'rejected' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setToDelete(listing)}
                      >
                        <Trash2Icon />
                        Supprimer
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>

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

      {/* ------------------------------------------------------------------ */}
      {/* Instructions de paiement manuel                                   */}
      {/* ------------------------------------------------------------------ */}
      {initiation !== null ? (
        <Dialog
          open={true}
          onOpenChange={(open) => {
            if (!open && !isGatewaySubmitting) {
              setInitiation(null);
              setPaidListing(null);
              void request.reload();
            }
          }}
        >
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Régler les frais de publication</DialogTitle>
              <DialogDescription>
                {initiation.mode === 'gateway'
                  ? 'Paiement direct et sécurisé par Orange Money.'
                  : 'Effectuez le transfert manuel puis contactez notre équipe.'}
              </DialogDescription>
            </DialogHeader>

            {initiation.mode === 'gateway' ? (
              <OrangeMoneyGatewayForm
                amount={initiation.amount ?? paidListing?.publication_fee ?? 0}
                currency={initiation.currency ?? 'XOF'}
                label={paidListing?.title ?? 'Frais de publication'}
                defaultPhone={initiation.user_phone || user?.phone || ''}
                isSubmitting={isGatewaySubmitting}
                onSubmit={async ({ phone, otp }) => {
                  if (!paidListing) return;
                  setIsGatewaySubmitting(true);
                  try {
                    const res = await providerService.gatewayPayPublicationFee({
                      listing_id: paidListing.id,
                      phone,
                      otp,
                    });
                    notify.success(res.message);
                    setInitiation(null);
                    setPaidListing(null);
                    await request.reload();
                  } catch (cause) {
                    notify.apiError(cause, 'Échec du paiement Orange Money.');
                    throw cause;
                  } finally {
                    setIsGatewaySubmitting(false);
                  }
                }}
                onCancel={() => {
                  setInitiation(null);
                  setPaidListing(null);
                }}
              />
            ) : initiation.mode === 'manual' ? (
              <>
                <PaymentInstructions
                  instructions={initiation.instructions}
                  label={paidListing?.title ?? 'Frais de publication'}
                />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setInitiation(null);
                      setPaidListing(null);
                      void request.reload();
                    }}
                  >
                    Fermer
                  </Button>
                </DialogFooter>
              </>
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Suppression                                                       */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Supprimer cette annonce ?"
        description={
          toDelete
            ? `« ${toDelete.title} » sera définitivement retirée, photos incluses. Cette action est irréversible.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

export default ListingsPage;
