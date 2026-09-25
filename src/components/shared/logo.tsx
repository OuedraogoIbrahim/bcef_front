import { Link } from 'react-router-dom';

import defaultLogo from '@/assets/CTEL.jpeg';
import { useSettings } from '@/context/settings-context';
import { storageUrl } from '@/lib/api-client';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';
import { cn } from '@/lib/utils';

export interface LogoProps {
  /** Masque le nom et la baseline pour ne garder que le sigle. */
  compact?: boolean;
  /** Taille visuelle du logo */
  size?: 'sm' | 'md' | 'lg';
  /** Rend un lien vers l'accueil (défaut) ou un simple bloc. */
  to?: string | null;
  className?: string;
}

export function Logo({
  compact = false,
  size = 'md',
  to = paths.home,
  className,
}: LogoProps) {
  const { platformName, logo } = useSettings();
  const logoUrl = storageUrl(logo) || logo || defaultLogo;

  const initials =
    platformName
      .split(/\s+/)
      .map((word) => word[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'CT';

  const imageSizes = {
    sm: 'h-9 w-auto max-w-[36px]',
    md: 'h-11 sm:h-12 w-auto max-w-[170px]',
    lg: 'h-14 sm:h-16 w-auto max-w-[210px]',
  };

  const badgeSizes = {
    sm: 'size-9 text-xs',
    md: 'size-11 sm:size-12 text-sm',
    lg: 'size-14 sm:size-16 text-base',
  };

  const content = (
    <>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={platformName}
          className={cn(
            'shrink-0 rounded-lg object-contain transition-transform group-hover:scale-105',
            imageSizes[size],
          )}
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            'grid shrink-0 place-items-center rounded-xl bg-primary font-bold tracking-tight text-primary-foreground shadow-sm',
            badgeSizes[size],
          )}
        >
          {initials}
        </span>
      )}
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'font-heading font-bold tracking-tight text-foreground',
              size === 'lg'
                ? 'text-xl sm:text-2xl'
                : size === 'sm'
                  ? 'text-sm'
                  : 'text-base sm:text-lg',
            )}
          >
            {platformName}
          </span>
          <span
            className={cn(
              'font-medium text-muted-foreground',
              size === 'lg' ? 'text-xs' : 'text-[0.72rem]',
            )}
          >
            {PLATFORM.legalName}
          </span>
        </span>
      ) : null}
    </>
  );

  const classes = cn(
    'group inline-flex items-center gap-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded-lg',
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

