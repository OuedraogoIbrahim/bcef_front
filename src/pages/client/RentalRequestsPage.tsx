/**
 * Demandes de location du client.
 *
 * ⚠️ `GET /v1/client/rentals/my-requests` n'existe pas encore : le service
 * renvoie un tableau vide sur 404 plutôt que de faire échouer la page. On ne
 * peut donc pas distinguer « aucune demande » de « endpoint absent » — la page
 * l'annonce franchement au lieu de laisser croire à un historique vide.
 *
 * Tout le reste est prêt : dès que la route existe, la liste s'affiche sans
 * modification.
 */

import { Link } from 'react-router-dom';
import {
  CalendarClockIcon,
  CarIcon,
  InfoIcon,
  PlusIcon,
  UserCheckIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsync } from '@/hooks/use-async';
import { formatDate } from '@/lib/format';
import { clientService } from '@/services/client.service';
import { paths } from '@/routes/paths';
import type { RentalRequest } from '@/types/models';

/** Nombre de jours couverts, bornes incluses. */
function durationInDays(request: RentalRequest): number | null {
  const start = new Date(request.start_date).getTime();
  const end = new Date(request.end_date).getTime();

  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;

  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

function RequestCard({ request }: { request: RentalRequest }) {
  const days = durationInDays(request);

  return (
    <article className="space-y-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="font-heading text-sm font-semibold">
            {request.listing?.title ?? `Demande n° ${request.id}`}
          </h2>
          <p className="text-xs text-muted-foreground">
            Déposée le {formatDate(request.created_at)}
          </p>
        </div>
        <StatusBadge kind="rentalRequest" status={request.status} withDot />
      </div>

      <Separator />

      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Début</dt>
          <dd className="font-medium">{formatDate(request.start_date)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Fin</dt>
          <dd className="font-medium">{formatDate(request.end_date)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Durée</dt>
          <dd className="font-medium">
            {days ? `${days} jour${days > 1 ? 's' : ''}` : '—'}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        {request.need_driver ? (
          <Badge variant="secondary" className="gap-1.5">
            <UserCheckIcon className="size-3" />
            Avec chauffeur
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1.5">
            <CarIcon className="size-3" />
            Sans chauffeur
          </Badge>
        )}
        {request.listing ? (
          <Button
            variant="ghost"
            size="sm"
            render={<Link to={paths.listing(request.listing.id)} />}
          >
            Voir l'annonce
          </Button>
        ) : null}
      </div>

      {request.notes ? (
        <p className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
          {request.notes}
        </p>
      ) : null}
    </article>
  );
}

function RequestsSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="space-y-3 rounded-xl border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <Skeleton className="h-px w-full" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RentalRequestsPage() {
  const request = useAsync(() => clientService.rentalRequests(), []);

  const requests = request.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes demandes de location"
        description="Suivez l'avancement de vos demandes de véhicule, avec ou sans chauffeur."
        actions={
          <Button render={<Link to={paths.clientNewRentalRequest} />}>
            <PlusIcon />
            Nouvelle demande
          </Button>
        }
      />

      {request.isLoading ? (
        <RequestsSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={CalendarClockIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : requests.length === 0 ? (
        <>
          {/* Le service masque un 404 en liste vide : on le dit plutôt que de
              laisser penser que la demande a été perdue. */}
          <Alert>
            <InfoIcon />
            <AlertTitle>Suivi en ligne bientôt disponible</AlertTitle>
            <AlertDescription>
              Le suivi automatique des demandes est en cours de déploiement. Si
              vous avez déjà déposé une demande, notre équipe la traite
              normalement et vous rappelle — vous pouvez la relancer depuis la
              page de contact.
            </AlertDescription>
          </Alert>

          <EmptyState
            title="Aucune demande enregistrée"
            description="Décrivez votre besoin de véhicule et vos dates : nous revenons vers vous avec une proposition."
            icon={CalendarClockIcon}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button render={<Link to={paths.clientNewRentalRequest} />}>
                  <PlusIcon />
                  Déposer une demande
                </Button>
                <Button variant="outline" render={<Link to={paths.rentals} />}>
                  Voir les véhicules
                </Button>
              </div>
            }
          />
        </>
      ) : (
        <div className="space-y-4">
          {requests.map((item) => (
            <RequestCard key={item.id} request={item} />
          ))}
        </div>
      )}
    </div>
  );
}

export default RentalRequestsPage;
