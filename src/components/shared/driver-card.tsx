/**
 * Carte de chauffeur — page publique `/chauffeurs`.
 *
 * Le vivier n'a pas de photo : l'identité visuelle repose sur les initiales.
 *
 * Le téléphone est géré en trois états, distingués par `contact_info_locked` :
 * numéro affiché (accès à vie réglé), numéro masqué avec invitation à activer,
 * ou simple absence de numéro. `ContactGate` n'est pas réutilisable ici — il
 * est typé sur `Company` et son appel à l'action vise le détail d'une annonce —
 * on en reprend donc la logique, pas le code.
 */

import { Link } from 'react-router-dom';
import { LockIcon, PhoneIcon } from 'lucide-react';

import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { licenseBadgeLabel } from '@/lib/constants';
import { formatPhone, fullName, initials, telHref } from '@/lib/format';
import { paths } from '@/routes/paths';
import { cn } from '@/lib/utils';
import type { PublicDriver } from '@/types/models';

export interface DriverCardProps {
  driver: PublicDriver;
  className?: string;
}

export function DriverCard({ driver, className }: DriverCardProps) {
  const phoneHref = telHref(driver.phone);
  const isLocked = Boolean(driver.contact_info_locked);
  const experience = driver.experience_years;

  return (
    <article
      className={cn(
        'flex flex-col gap-3 rounded-xl border bg-card p-4 transition-all hover:border-foreground/15 hover:shadow-lg hover:shadow-foreground/5',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-muted font-heading text-sm font-semibold text-brand-foreground"
        >
          {initials(driver)}
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm leading-snug font-medium">
            {fullName(driver)}
          </h3>
          {experience !== null && experience !== undefined ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {experience} an{experience > 1 ? 's' : ''} d'expérience
            </p>
          ) : null}
        </div>

        <StatusBadge kind="driver" status={driver.status} withDot />
      </div>

      {/* Catégories de permis détenues. */}
      {driver.license_types.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {driver.license_types.map((license) => (
            <Badge key={license} variant="outline" className="font-normal">
              {licenseBadgeLabel(license)}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="mt-auto border-t pt-3">
        {phoneHref ? (
          <a
            href={phoneHref}
            className="flex items-center gap-1.5 text-xs font-medium hover:underline"
          >
            <PhoneIcon className="size-3.5 shrink-0" />
            {formatPhone(driver.phone)}
          </a>
        ) : isLocked ? (
          <Link
            to={`${paths.clientActivate}?redirect=${encodeURIComponent(paths.drivers)}`}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            <LockIcon className="size-3.5 shrink-0" />
            Coordonnées masquées
          </Link>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <PhoneIcon className="size-3.5 shrink-0" />
            Aucun numéro renseigné
          </p>
        )}
      </div>
    </article>
  );
}

/** Squelette calqué sur la carte, pour la grille en chargement. */
export function DriverCardSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="size-11 shrink-0 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
        </div>
        <Skeleton className="h-5 w-20" />
      </div>
      <div className="flex gap-1.5">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-16" />
      </div>
      <Skeleton className="mt-1 h-3 w-1/2" />
    </div>
  );
}

export default DriverCard;
