/**
 * Historique des frais de publication du fournisseur.
 *
 * Chaque ligne correspond à une annonce validée dont les frais ont été engagés.
 * Le fournisseur y vérifie surtout deux choses : ce qui est encore en attente
 * de confirmation (transferts manuels rapprochés par l'équipe BCEF), et la
 * référence de transaction à citer au support en cas de litige.
 *
 * La page vit dans l'URL (`?page=`) : le backend renvoie un paginator Laravel
 * brut sur `GET /v1/provider/payments`.
 *
 * ⚠️ Le règlement ne se déclenche pas d'ici mais depuis l'annonce
 * (`POST /v1/provider/payments/initiate` avec `{ listing_id }`) : cette page
 * est en lecture seule et renvoie vers les annonces concernées.
 */

import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  CreditCardIcon,
  InfoIcon,
  ReceiptTextIcon,
  WalletIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard, StatCardSkeleton } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAsync } from '@/hooks/use-async';
import { PAYMENT_TYPE_LABEL } from '@/lib/constants';
import { formatDateTime, formatPrice } from '@/lib/format';
import { providerService } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { Payment } from '@/types/models';

const PER_PAGE = 15;

/** Mode de règlement lisible, quel que soit ce que remonte le backend. */
function methodLabel(payment: Payment): string {
  if (payment.payment_method) return payment.payment_method;
  return payment.is_manual ? 'Transfert manuel' : 'Orange Money';
}

function PaymentsSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ml-auto h-5 w-20 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </div>
      ))}
    </div>
  );
}

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const request = useAsync(
    () => providerService.payments({ page, per_page: PER_PAGE }),
    [page],
  );

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    setSearchParams(params, { replace: true });
  };

  const payments = request.data?.data ?? [];

  /**
   * Totaux calculés sur la page affichée seulement : le backend n'expose pas
   * d'agrégats côté fournisseur, et l'annoncer serait mentir sur la portée.
   */
  const completedTotal = payments
    .filter((payment) => payment.status === 'completed')
    .reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0);
  const pendingTotal = payments
    .filter((payment) => payment.status === 'pending')
    .reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0);
  const hasPending = pendingTotal > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes règlements"
        description="Les frais de publication engagés sur vos annonces, avec leur état de confirmation."
        actions={
          <Button
            variant="outline"
            render={<Link to={`${paths.providerListings}?status=awaiting_payment`} />}
          >
            <WalletIcon />
            Annonces à régler
          </Button>
        }
      />

      {hasPending ? (
        <Alert>
          <InfoIcon />
          <AlertTitle>Un règlement attend confirmation</AlertTitle>
          <AlertDescription>
            Les transferts manuels sont rapprochés par notre équipe. L'annonce
            concernée est diffusée dès que le versement est confirmé — inutile de
            payer une seconde fois.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {request.isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Règlements confirmés"
              value={formatPrice(completedTotal)}
              hint="Sur la page affichée"
              icon={ReceiptTextIcon}
              tone="success"
            />
            <StatCard
              label="En attente"
              value={formatPrice(pendingTotal)}
              hint={hasPending ? 'Rapprochement en cours' : 'Rien en attente'}
              icon={WalletIcon}
              tone={hasPending ? 'warning' : 'neutral'}
            />
            <StatCard
              label="Opérations"
              value={request.data?.total ?? 0}
              hint="Depuis la création du compte"
              icon={CreditCardIcon}
              tone="neutral"
            />
          </>
        )}
      </div>

      {request.isLoading ? (
        <PaymentsSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={CreditCardIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : payments.length === 0 ? (
        <EmptyState
          title="Aucun règlement"
          description="Les frais de publication apparaissent ici dès qu'une de vos annonces est validée par BCEF."
          icon={ReceiptTextIcon}
          action={
            <Button variant="outline" render={<Link to={paths.providerListings} />}>
              Voir mes annonces
              <ArrowRightIcon />
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Objet</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Référence</TableHead>
                  <TableHead>État</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-medium">
                      {payment.listing ? (
                        <Link
                          to={paths.providerListing(payment.listing.id)}
                          className="hover:underline"
                        >
                          {payment.listing.title}
                        </Link>
                      ) : (
                        (PAYMENT_TYPE_LABEL[payment.type] ?? payment.type)
                      )}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {PAYMENT_TYPE_LABEL[payment.type] ?? payment.type}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPrice(payment.amount, payment.currency)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {methodLabel(payment)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {payment.transaction_reference ?? '—'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge kind="payment" status={payment.status} withDot />
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {formatDateTime(payment.paid_at ?? payment.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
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
              itemLabel="règlements"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

export default PaymentsPage;
