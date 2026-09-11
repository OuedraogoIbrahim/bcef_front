/**
 * Carte de KPI des tableaux de bord. La valeur est mise en avant, l'écart et le
 * libellé secondaire restent discrets pour ne pas concurrencer le chiffre.
 */

import type { ComponentType, ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Précision sous la valeur (« dont 12 publiées »). */
  hint?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  /** Teinte de l'icône, alignée sur les tons de StatusBadge. */
  tone?: 'neutral' | 'primary' | 'brand' | 'success' | 'warning' | 'danger';
  /** Rend la carte cliquable via le parent (Link en `render`). */
  className?: string;
}

const TONE_CLASS = {
  neutral: 'bg-foreground/5 text-foreground',
  primary: 'bg-primary/10 text-primary',
  brand: 'bg-brand-muted text-brand-foreground',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  danger: 'bg-destructive/10 text-destructive',
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-foreground/15',
        className,
      )}
    >
      {Icon ? (
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg',
            TONE_CLASS[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
      ) : null}

      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl leading-none font-semibold tracking-tight tabular-nums">
          {value}
        </p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <Skeleton className="size-9 rounded-lg" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-6 w-16" />
      </div>
    </div>
  );
}

export default StatCard;
