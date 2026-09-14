/**
 * Marque BCEF. Le sigle est composé en CSS plutôt qu'importé en image :
 * il reste net à toutes les tailles et suit le thème clair/sombre.
 */

import { Link } from 'react-router-dom';

import { useSettings } from '@/context/settings-context';
import { storageUrl } from '@/lib/api-client';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';
import { cn } from '@/lib/utils';

export interface LogoProps {
  /** Masque le nom et la baseline pour ne garder que le sigle. */
  compact?: boolean;
  /** Rend un lien vers l'accueil (défaut) ou un simple bloc. */
  to?: string | null;
  className?: string;
}

export function Logo({ compact = false, to = paths.home, className }: LogoProps) {
  const { platformName, logo } = useSettings();
  const logoUrl = storageUrl(logo) || logo;

  const initials = platformName
    .split(/\s+/)
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'BC';

  const content = (
    <>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={platformName}
          className="size-9 shrink-0 rounded-lg object-contain"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold tracking-tight text-primary-foreground shadow-sm"
        >
          {initials}
        </span>
      )}
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-heading text-base font-semibold tracking-tight">
            {platformName}
          </span>
          <span className="text-[0.7rem] text-muted-foreground">
            {PLATFORM.legalName}
          </span>
        </span>
      ) : null}
    </>
  );

  const classes = cn(
    'inline-flex items-center gap-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded-lg',
    className,
  );

  if (!to) {
    return <span className={classes}>{content}</span>;
  }

  return (
    <Link to={to} className={classes} aria-label={`${platformName} — accueil`}>
      {content}
    </Link>
  );
}

export default Logo;
