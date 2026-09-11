/**
 * Tableau de bord client.
 *
 * Vue d'ensemble de ce qui concerne le client : l'état de son accès à vie
 * (le seul règlement qu'il ait à faire sur la plateforme), ses demandes de
 * location en cours et ses derniers paiements.
 *
 * Les deux listes sont chargées en parallèle et échouent indépendamment : une
 * route de location absente (voir `clientService.rentalRequests`) ne doit pas
 * priver le client de son historique de paiements.
 */

import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CreditCardIcon,
  ReceiptTextIcon,
  SparklesIcon,
  UserCogIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard, StatCardSkeleton } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { PAYMENT_TYPE_LABEL } from '@/lib/constants';
import { formatDate, formatDateTime, formatPrice } from '@/lib/format';
import { clientService } from '@/services/client.service';
import { paths } from '@/routes/paths';

/** Nombre de lignes affichées dans chaque aperçu. */
const PREVIEW_SIZE = 4;

function ListSkeleton({ rows = PREVIEW_SIZE }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="ml-auto h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const { user, hasLifetimeAccess } = useAuth();

  const paymentsRequest = useAsync(
    () => clientService.payments({ per_page: PREVIEW_SIZE }),
    [],
  );
  const requestsRequest = useAsync(() => clientService.rentalRequests(), []);

  const payments = paymentsRequest.data?.data ?? [];
  const requests = requestsRequest.data ?? [];

  const pendingPayments = payments.filter(
    (payment) => payment.status === 'pending',
  ).length;
  const activeRequests = requests.filter(
    (request) => request.status === 'pending' || request.status === 'confirmed',
  ).length;

  const isLoadingStats = paymentsRequest.isLoading || requestsRequest.isLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title={user ? `Bonjour ${user.first_name}` : 'Mon compte'}
        description="Votre accès, vos demandes de location et vos règlements en un coup d'œil."
        actions={
          <Button
            variant="outline"
            render={<Link to={paths.clientProfile} />}
          >
            <UserCogIcon />
            Mon profil
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Accès à vie : l'information la plus structurante pour un client    */}
      {/* ------------------------------------------------------------------ */}
      {hasLifetimeAccess ? null : (
        <Alert>
          <SparklesIcon />
          <AlertTitle>Débloquez les coordonnées des fournisseurs</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Le catalogue et les prix sont libres d'accès. Un règlement unique
              ouvre le téléphone, le WhatsApp et l'e-mail de tous les
              fournisseurs, définitivement.
            </span>
            <Button size="sm" render={<Link to={paths.clientActivate} />}>
              Activer mon accès
              <ArrowRightIcon />
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoadingStats ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Accès à vie"
              value={hasLifetimeAccess ? 'Actif' : 'Non activé'}
              hint={
                hasLifetimeAccess
                  ? 'Coordonnées visibles sur toutes les annonces'
                  : 'Coordonnées encore masquées'
              }
              icon={SparklesIcon}
              tone={hasLifetimeAccess ? 'success' : 'warning'}
            />
            <StatCard
              label="Demandes de location"
              value={activeRequests}
              hint={
                requests.length > activeRequests
                  ? `${requests.length} au total`
                  : 'En attente ou confirmées'
              }
              icon={CalendarClockIcon}
              tone="brand"
            />
            <StatCard
              label="Règlements"
              value={paymentsRequest.data?.total ?? payments.length}
              hint={
                pendingPayments > 0
                  ? `${pendingPayments} en attente de confirmation`
                  : 'Tous confirmés'
              }
              icon={CreditCardIcon}
              tone={pendingPayments > 0 ? 'warning' : 'neutral'}
            />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ---------------------------------------------------------------- */}
        {/* Demandes de location                                            */}
        {/* ---------------------------------------------------------------- */}
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-sm font-semibold">
              Mes demandes de location
            </h2>
            <Button
              variant="ghost"
              size="sm"
              render={<Link to={paths.clientRentalRequests} />}
            >
              Tout voir
              <ArrowRightIcon />
            </Button>
          </div>

          <Separator />

          {requestsRequest.isLoading ? (
            <ListSkeleton />
          ) : requestsRequest.error ? (
            <EmptyState
              title="Chargement impossible"
              description={requestsRequest.error}
              icon={CalendarClockIcon}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void requestsRequest.reload()}
                >
                  Réessayer
                </Button>
              }
            />
          ) : requests.length === 0 ? (
            <EmptyState
              title="Aucune demande"
              description="Réservez un véhicule, avec ou sans chauffeur : notre équipe confirme la disponibilité."
              icon={CalendarClockIcon}
              action={
                <Button
                  size="sm"
                  render={<Link to={paths.clientNewRentalRequest} />}
                >
                  Déposer une demande
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {requests.slice(0, PREVIEW_SIZE).map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-medium">
                      {request.listing?.title ?? `Demande n° ${request.id}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(request.start_date)} →{' '}
                      {formatDate(request.end_date)}
                      {request.need_driver ? ' • avec chauffeur' : ''}
                    </p>
                  </div>
                  <StatusBadge kind="rentalRequest" status={request.status} />
                </li>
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
              render={<Link to={paths.clientPayments} />}
            >
              Tout voir
              <ArrowRightIcon />
            </Button>
          </div>

          <Separator />

          {paymentsRequest.isLoading ? (
            <ListSkeleton />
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
              description="Votre historique se remplit dès votre premier paiement sur la plateforme."
              icon={ReceiptTextIcon}
              action={
                hasLifetimeAccess ? null : (
                  <Button size="sm" render={<Link to={paths.clientActivate} />}>
                    Activer mon accès
                  </Button>
                )
              }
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
                      {PAYMENT_TYPE_LABEL[payment.type] ?? payment.type}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(payment.paid_at ?? payment.created_at)}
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
          to={paths.catalog}
          className="group space-y-1 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <p className="font-heading text-sm font-semibold">
            Parcourir le catalogue
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Véhicules, électroménager, transport et location.
          </p>
        </Link>
        <Link
          to={paths.clientNewRentalRequest}
          className="group space-y-1 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <p className="font-heading text-sm font-semibold">
            Réserver un véhicule
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Avec ou sans chauffeur, sur les dates de votre choix.
          </p>
        </Link>
        <Link
          to={paths.contact}
          className="group space-y-1 rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 hover:bg-brand-muted/30"
        >
          <p className="font-heading text-sm font-semibold">
            Contacter le support
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Une question sur un paiement ou une annonce.
          </p>
        </Link>
      </div>

      {user?.is_identity_verified === false ? (
        <p className="text-xs text-muted-foreground">
          <Badge variant="outline" className="mr-2">
            Info
          </Badge>
          Aucune pièce d'identité n'est requise pour acheter sur la plateforme.
        </p>
      ) : null}
    </div>
  );
}

export default DashboardPage;
