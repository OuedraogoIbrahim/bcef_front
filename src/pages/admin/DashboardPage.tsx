/**
 * Tableau de bord de l'administration.
 *
 * Un seul appel — `GET /v1/admin/dashboard` — porte toutes les statistiques de
 * la plateforme. La page les organise selon ce qui demande une action : la file
 * de modération et les pièces d'identité en attente passent avant les chiffres
 * de fond, parce qu'un fournisseur bloqué en validation ne vend pas et qu'une
 * annonce validée non réglée ne rapporte rien.
 *
 * ⚠️ Le backend ne renvoie aucune série temporelle : aucun graphique n'est
 * affiché ici plutôt que d'en inventer un à partir de totaux.
 */

import { Link } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  BanIcon,
  CreditCardIcon,
  LayoutDashboardIcon,
  PackageIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard, StatCardSkeleton } from '@/components/shared/stat-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { formatNumber, formatPrice } from '@/lib/format';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';

/** Une ligne de répartition du cycle de vie des annonces. */
function DistributionRow({
  label,
  value,
  total,
  to,
}: {
  label: string;
  value: number;
  total: number;
  to: string;
}) {
  const share = total > 0 ? Math.round((value / total) * 100) : 0;

  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60"
    >
      <span className="min-w-40 text-xs text-muted-foreground group-hover:text-foreground">
        {label}
      </span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${share}%` }}
        />
      </span>
      <span className="w-16 text-right text-sm font-medium tabular-nums">
        {formatNumber(value)}
      </span>
    </Link>
  );
}

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const request = useAsync(() => adminService.dashboard(), []);

  const stats = request.data;

  if (request.error && !stats) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Tableau de bord"
          description="Vue d'ensemble de l'activité BCEF."
        />
        <EmptyState
          title="Statistiques indisponibles"
          description={request.error}
          icon={LayoutDashboardIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      </div>
    );
  }

  const pendingValidation = stats?.listings.pending_validation ?? 0;
  const pendingKyc = stats?.kyc.pending ?? 0;
  const pendingPayments = stats?.payments.total_pending ?? 0;
  const listingsTotal = stats?.listings.total ?? 0;

  const canValidateListings = hasPermission('validate_listings');
  const canVerifyKyc = hasPermission('verify_identity');
  const canManagePayments = hasPermission('manage_payments');
  const canManageUsers = hasPermission('manage_users');
  const canViewAuditLogs = hasPermission('view_audit_logs');

  return (
    <div className="space-y-6">
      <PageHeader
        title={user ? `Bonjour ${user.first_name}` : 'Tableau de bord'}
        description="L'état de la plateforme, et ce qui attend une décision de votre part."
        actions={
          canViewAuditLogs ? (
            <Button variant="outline" render={<Link to={paths.adminAuditLogs} />}>
              Journal d'activité
              <ArrowRightIcon />
            </Button>
          ) : undefined
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Files d'attente : ce qui bloque quelqu'un d'autre                  */}
      {/* ------------------------------------------------------------------ */}
      {canValidateListings && pendingValidation > 0 ? (
        <Alert>
          <BadgeCheckIcon />
          <AlertTitle>
            {formatNumber(pendingValidation)} annonce
            {pendingValidation > 1 ? 's' : ''} en attente de validation
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Tant qu'une annonce n'est pas validée, le fournisseur ne peut ni
              régler ses frais ni être diffusé.
            </span>
            <Button size="sm" render={<Link to={paths.adminModeration} />}>
              Ouvrir la file
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {canVerifyKyc && pendingKyc > 0 ? (
        <Alert>
          <ShieldCheckIcon />
          <AlertTitle>
            {formatNumber(pendingKyc)} pièce{pendingKyc > 1 ? 's' : ''} d'identité
            à vérifier
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              La vérification d'identité conditionne la confiance accordée aux
              fournisseurs publiés.
            </span>
            <Button size="sm" variant="outline" render={<Link to={paths.adminKyc} />}>
              Vérifier
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {canManagePayments && pendingPayments > 0 ? (
        <Alert>
          <WalletIcon />
          <AlertTitle>
            {formatNumber(pendingPayments)} paiement
            {pendingPayments > 1 ? 's' : ''} en attente de confirmation
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Les transferts Orange Money manuels doivent être rapprochés à la
              main : la confirmation publie l'annonce ou ouvre l'accès du client.
            </span>
            <Button
              size="sm"
              variant="outline"
              render={<Link to={`${paths.adminPayments}?status=pending`} />}
            >
              Rapprocher
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Revenus                                                           */}
      {/* ------------------------------------------------------------------ */}
      {canManagePayments ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {request.isLoading ? (
            <>
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </>
          ) : (
            <>
              <StatCard
                label="Recettes totales"
                value={formatPrice(stats?.payments.revenue_total)}
                hint="Frais de publication et accès à vie confondus"
                icon={TrendingUpIcon}
                tone="success"
              />
              <StatCard
                label="Recettes du mois"
                value={formatPrice(stats?.payments.revenue_month)}
                hint="Paiements confirmés ce mois-ci"
                icon={CreditCardIcon}
                tone="primary"
              />
              <StatCard
                label="Paiements confirmés"
                value={formatNumber(stats?.payments.total_completed ?? 0)}
                hint={`dont ${formatNumber(stats?.payments.manual_payments ?? 0)} en transfert manuel`}
                icon={WalletIcon}
                tone="neutral"
              />
              <StatCard
                label="Accès à vie vendus"
                value={formatNumber(stats?.users.with_lifetime_access ?? 0)}
                hint="Clients pouvant voir les coordonnées"
                icon={SparklesIcon}
                tone="brand"
              />
            </>
          )}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* ---------------------------------------------------------------- */}
        {/* Cycle de vie des annonces                                       */}
        {/* ---------------------------------------------------------------- */}
        {canValidateListings ? (
          <section className="space-y-4 rounded-xl border bg-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-heading text-base font-semibold">
                  Cycle de vie des annonces
                </h2>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(listingsTotal)} annonce
                  {listingsTotal > 1 ? 's' : ''} au total, tous statuts confondus.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                render={<Link to={paths.adminListings} />}
              >
                Tout voir
                <ArrowRightIcon />
              </Button>
            </div>

            <Separator />

            {request.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="h-9 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : (
              <div className="-mx-2 space-y-0.5">
                <DistributionRow
                  label="En attente de validation"
                  value={pendingValidation}
                  total={listingsTotal}
                  to={paths.adminModeration}
                />
                <DistributionRow
                  label="Paiement requis"
                  value={stats?.listings.awaiting_payment ?? 0}
                  total={listingsTotal}
                  to={`${paths.adminListings}?status=awaiting_payment`}
                />
                <DistributionRow
                  label="Publiées"
                  value={stats?.listings.published ?? 0}
                  total={listingsTotal}
                  to={`${paths.adminListings}?status=published`}
                />
                <DistributionRow
                  label="Rejetées"
                  value={stats?.listings.rejected ?? 0}
                  total={listingsTotal}
                  to={`${paths.adminListings}?status=rejected`}
                />
                <DistributionRow
                  label="Archivées"
                  value={stats?.listings.archived ?? 0}
                  total={listingsTotal}
                  to={`${paths.adminListings}?status=archived`}
                />
              </div>
            )}
          </section>
        ) : null}

        {/* ---------------------------------------------------------------- */}
        {/* Comptes & vérifications                                         */}
        {/* ---------------------------------------------------------------- */}
        {(canManageUsers || canVerifyKyc) ? (
          <div className="space-y-6">
            {canManageUsers ? (
              <section className="space-y-4 rounded-xl border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-heading text-base font-semibold">Comptes</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    render={<Link to={paths.adminUsers} />}
                  >
                    Gérer
                  </Button>
                </div>

                <Separator />

                <dl className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UsersIcon className="size-3.5" />
                      Comptes actifs
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(stats?.users.active ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <BanIcon className="size-3.5" />
                      Comptes suspendus
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(stats?.users.inactive ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <PackageIcon className="size-3.5" />
                      Total inscrits
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(stats?.users.total ?? 0)}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}

            {canVerifyKyc ? (
              <section className="space-y-4 rounded-xl border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-heading text-base font-semibold">
                    Vérifications d'identité
                  </h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    render={<Link to={paths.adminKyc} />}
                  >
                    Ouvrir
                  </Button>
                </div>

                <Separator />

                <dl className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <AlertTriangleIcon className="size-3.5" />
                      En attente
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(pendingKyc)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <BadgeCheckIcon className="size-3.5" />
                      Approuvées
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(stats?.kyc.approved ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                      <BanIcon className="size-3.5" />
                      Rejetées
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(stats?.kyc.rejected ?? 0)}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>

      {!canValidateListings && !canManagePayments && !canManageUsers && !canVerifyKyc && (
        <Alert>
          <SparklesIcon />
          <AlertTitle>Bienvenue sur votre espace de travail</AlertTitle>
          <AlertDescription>
            Vos accès sont configurés selon les responsabilités attribuées à votre rôle.
            Utilisez le menu de navigation latéral pour accéder à vos modules autorisés.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

export default DashboardPage;
