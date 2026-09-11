/**
 * Affichage d'un prix BCEF : montant en FCFA + modalité tarifaire.
 * « Sur devis » remplace le montant quand la période vaut `estimate`.
 */

import { cn } from '@/lib/utils';
import { formatPrice, PRICE_PERIOD_SUFFIX } from '@/lib/format';
import type { Currency } from '@/types/api';
import type { PricePeriod } from '@/types/models';

const SIZE_CLASS = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-xl',
  xl: 'text-2xl sm:text-3xl',
} as const;

export interface PriceTagProps {
  value: string | number | null | undefined;
  period?: PricePeriod;
  currency?: Currency;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}

export function PriceTag({
  value,
  period = 'fixed',
  currency = 'XOF',
  size = 'md',
  className,
}: PriceTagProps) {
  if (period === 'estimate') {
    return (
      <span
        className={cn(
          'font-semibold tracking-tight text-foreground',
          SIZE_CLASS[size],
          className,
        )}
      >
        Sur devis
      </span>
    );
  }

  const suffix = PRICE_PERIOD_SUFFIX[period];

  return (
    <span className={cn('inline-flex items-baseline gap-1', className)}>
      <span
        className={cn(
          'font-semibold tracking-tight text-foreground tabular-nums',
          SIZE_CLASS[size],
        )}
      >
        {formatPrice(value, currency)}
      </span>
      {suffix ? (
        <span className="text-xs font-medium text-muted-foreground">{suffix}</span>
      ) : null}
    </span>
  );
}

export default PriceTag;
