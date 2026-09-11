/**
 * Tableau de bord fournisseur.
 *
 * Le fournisseur a un enjeu principal : savoir ce qui bloque la diffusion de
 * ses annonces. La page met donc en avant, dans cet ordre, les annonces en
 * attente de paiement (une action lui appartient), celles en attente de
 * validation (l'admin travaille), et celles rejetées (à corriger).
 *
 * Les statistiques sont dérivées d'une page d'annonces suffisamment large :
 * le backend n'expose pas de route d'agrégats côté fournisseur.
 */

import { Link } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ClockIcon,
  CreditCardIcon,
  FileTextIcon,
  PackageIcon,
  PlusIcon,
  WalletIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard, StatCardSkeleton } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { formatDate, formatPrice, formatPriceWithPeriod } from '@/lib/format';
import { providerService } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { Listing } from '@/types/models';

/** Assez large pour des compteurs justes sans peser sur le chargement. */
const STATS_PAGE_SIZE = 100;
const PREVIEW_SIZE = 5;

function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-lg" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Ligne compacte d'annonce, utilisée par les trois aperçus. */
function ListingRow({ listing }: { listing: Listing }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <Link
          to={paths.providerListing(listing.id)}
          className="block truncate text-sm font-medium hover:underline"
        >
          {listing.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {formatPriceWithPeriod(listing.price, listing.price_period)}
          {listing.created_at ? ` • déposée le ${formatDate(listing.created_at)}` : ''}
        </p>
      </div>
      <StatusBadge kind="listing" status={listing.status} />
    </li>
  );
}

export function DashboardPage() {
  const { user } = useAuth();

  const listingsRequest = useAsync(
    () => providerService.listings({ per_page: STATS_PAGE_SIZE }),
    [],
  );
  const paymentsRequest = useAsync(
    () => providerService.payments({ per_page: PREVIEW_SIZE }),
    [],
  );

  const listings = listingsRequest.data?.data ?? [];
  const payments = paymentsRequest.data?.data ?? [];

  const byStatus = (status: Listing['status']) =>
    listings.filter((listing) => listing.status === status);

  const awaitingPayment = byStatus('awaiting_payment');
  const pending = byStatus('pending_validation');
  const published = byStatus('published');
  const rejected = byStatus('rejected');

  /** Total dû : somme des frais de publication des annonces validées. */
  const dueTotal = awaitingPayment.reduce(
    (sum, listing) => sum + Number(listing.publication_fee ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={user ? `Bonjour ${user.first_name}` : 'Espace fournisseur'}
        description="L'état de vos annonces et ce qui reste à faire pour les diffuser."
        actions={
          <Button render={<Link to={paths.providerListingNew} />}>
            <PlusIcon />
            Nouvelle annonce
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Ce qui appartient au fournisseur : régler les frais               */}
      {/* ------------------------------------------------------------------ */}
      {awaitingPayment.length > 0 ? (
        <Alert>
          <WalletIcon />
          <AlertTitle>
            {awaitingPayment.length} annonce{awaitingPayment.length > 1 ? 's' : ''}{' '}
            validée{awaitingPayment.length > 1 ? 's' : ''} en attente de règlement
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Les frais de publication débloquent la diffusion dans le catalogue.
              {dueTotal > 0 ? ` Total à régler : ${formatPrice(dueTotal)}.` : ''}
            </span>
            <Button
              size="sm"
              render={
                <Link to={`${paths.providerListings}?status=awaiting_payment`} />
              }
            >
              Régler maintenant
              <ArrowRightIcon />
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {rejected.length > 0 ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>
            {rejected.length} annonce{rejected.length > 1 ? 's' : ''} à corriger
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Un administrateur a signalé des points à reprendre. Après
              correction, l'annonce repart automatiquement en validation.
            </span>
            <Button
              size="sm"
              variant="outline"
              render={<Link to={`${paths.providerListings}?status=rejected`} />}
            >
              Voir les motifs
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {listingsRequest.isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Annonces publiées"
              value={published.length}
              hint={`${listingsRequest.data?.total ?? listings.length} au total`}
              icon={PackageIcon}
              tone="success"
            />
            <StatCard
              label="En validation"
              value={pending.length}
              hint="Examinées par BCEF"
              icon={ClockIcon}
              tone="primary"
            />
            <StatCard
              label="Paiement requis"
              value={awaitingPayment.length}
              hint={dueTotal > 0 ? formatPrice(dueTotal) : 'Rien à régler'}
              icon={WalletIcon}
              tone={awaitingPayment.length > 0 ? 'warning' : 'neutral'}
            />
            <StatCard
              label="À corriger"
              value={rejected.length}
              hint={rejected.length > 0 ? 'Motif indiqué sur la fiche' : 'Aucun rejet'}
              icon={AlertTriangleIcon}
              tone={rejected.length > 0 ? 'danger' : 'neutral'}
            />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ---------------------------------------------------------------- */}
        {/* Annonces récentes                                              */}
        {/* ---------------------------------------------------------------- */}
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-sm font-semibold">
              Mes annonces récentes
            </h2>
            <Button
              variant="ghost"
              size="sm"
              render={<Link to={paths.providerListings} />}
            >
              Tout voir
              <ArrowRightIcon />
            </Button>
          </div>

          <Separator />

          {listingsRequest.isLoading ? (
            <RowsSkeleton />
          ) : listingsRequest.error ? (
            <EmptyState
              title="Chargement impossible"
              description={listingsRequest.error}
              icon={PackageIcon}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void listingsRequest.reload()}
                >
                  Réessayer
                </Button>
              }
            />
          ) : listings.length === 0 ? (
            <EmptyState
              title="Aucune annonce"
              description="Déposez votre première annonce : elle passe en validation, puis vous réglez les frais de publication."
              icon={PackageIcon}
              action={
                <Button size="sm" render={<Link to={paths.providerListingNew} />}>
                  <PlusIcon />
                  Créer une annonce
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {listings.slice(0, PREVIEW_SIZE).map((listing) => (
                <ListingRow key={listing.id} listing={listing} />
              ))}
            </ul>
          )}
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Derniers paiements                                              */}
        {/* ---------------------------------------------------------------- */}
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-sm font-semibold">
              Derniers règlements
            </h2>
            <Button
              variant="ghost"
              size="sm"
              render={<Link to={paths.providerPayments} />}
            >
              Tout voir
              <ArrowRightIcon />
            </Button>
          </div>

          <Separator />

          {paymentsRequest.isLoading ? (
            <RowsSkeleton />
          ) : paymentsRequest.error ? (
            <EmptyState
              title="Chargement impossible"
              description={paymentsRequest.error}
              icon={CreditCardIcon}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void paymentsRequest.reload()}
                >
                  Réessayer
                </Button>
              }
            />
          ) : payments.length === 0 ? (
            <EmptyState
              title="Aucun règlement"
              description="Les frais de publication apparaissent ici dès qu'une annonce est validée."
              icon={CreditCardIcon}
            />
          ) : (
            <ul className="space-y-3">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-medium">
                      {payment.listing?.title ?? 'Frais de publication'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(payment.paid_at ?? payment.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">
                      {formatPrice(payment.amount, payment.currency)}
                    </span>
                    <StatusBadge kind="payment" status={payment.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Raccourcis                                                        */}
      {/* ------------------------------------------------------------------ */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to={paths.providerCompany}
          className="space-y-1 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <p className="font-heading text-sm font-semibold">Profil entreprise</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Ce que voient les clients ayant débloqué vos coordonnées.
          </p>
        </Link>
        <Link
          to={paths.providerKyc}
          className="space-y-1 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <p className="font-heading text-sm font-semibold">Vérification d'identité</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Requise avant validation de vos annonces.
          </p>
        </Link>
        <Link
          to={paths.providerDocuments}
          className="flex items-start gap-3 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="space-y-1">
            <span className="block font-heading text-sm font-semibold">
              Documents administratifs
            </span>
            <span className="block text-xs leading-relaxed text-muted-foreground">
              Pièces demandées par BCEF.
            </span>
          </span>
        </Link>
      </div>
    </div>
  );
}

export default DashboardPage;
