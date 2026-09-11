/**
 * Historique des paiements du client.
 *
 * Deux lignes seulement peuvent apparaître dans la pratique — l'accès à vie et
 * d'éventuelles tentatives antérieures — mais la page reste paginée car le
 * backend renvoie un paginator Laravel brut (`GET /v1/client/payments`).
 *
 * La page numérique vit dans l'URL : un client au support peut ainsi renvoyer
 * un lien exact, et un retour arrière retombe sur la bonne page.
 */

import { Link, useSearchParams } from 'react-router-dom';
import {
  CreditCardIcon,
  InfoIcon,
  ReceiptTextIcon,
  SparklesIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { useAuth } from '@/hooks/use-auth';
import { PAYMENT_TYPE_LABEL } from '@/lib/constants';
import { formatDateTime, formatPrice } from '@/lib/format';
import { clientService } from '@/services/client.service';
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
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ml-auto h-5 w-20 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </div>
      ))}
    </div>
  );
}

export function PaymentsPage() {
  const { hasLifetimeAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const request = useAsync(
    () => clientService.payments({ page, per_page: PER_PAGE }),
    [page],
  );

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    setSearchParams(params, { replace: true });
  };

  const payments = request.data?.data ?? [];
  const hasPending = payments.some((payment) => payment.status === 'pending');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes paiements"
        description="Chaque règlement effectué sur la plateforme, avec son état de confirmation."
        actions={
          hasLifetimeAccess ? (
            <Badge variant="secondary" className="gap-1.5">
              <SparklesIcon className="size-3" />
              Accès à vie actif
            </Badge>
          ) : (
            <Button size="sm" render={<Link to={paths.clientActivate} />}>
              <SparklesIcon />
              Activer mon accès
            </Button>
          )
        }
      />

      {hasPending ? (
        <Alert>
          <InfoIcon />
          <AlertTitle>Un règlement attend confirmation</AlertTitle>
          <AlertDescription>
            Les transferts manuels sont validés par notre équipe. Votre accès
            s'ouvre dès que le versement est rapproché de votre compte.
          </AlertDescription>
        </Alert>
      ) : null}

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
          title="Aucun paiement pour le moment"
          description="Votre historique se remplira dès votre premier règlement sur la plateforme."
          icon={ReceiptTextIcon}
          action={
            hasLifetimeAccess ? (
              <Button variant="outline" render={<Link to={paths.catalog} />}>
                Parcourir les annonces
              </Button>
            ) : (
              <Button render={<Link to={paths.clientActivate} />}>
                <SparklesIcon />
                Activer mon accès à vie
              </Button>
            )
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
                      {PAYMENT_TYPE_LABEL[payment.type] ?? payment.type}
                      {payment.listing ? (
                        <span className="block max-w-56 truncate text-xs font-normal text-muted-foreground">
                          {payment.listing.title}
                        </span>
                      ) : null}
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
              itemLabel="paiements"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

export default PaymentsPage;
