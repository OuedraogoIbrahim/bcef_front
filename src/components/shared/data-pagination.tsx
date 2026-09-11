/**
 * Pagination pilotée par le paginator Laravel.
 *
 * Le composant ne navigue pas lui-même : il remonte la page demandée, à charge
 * de l'appelant de la porter dans l'URL ou dans son état local. Les boutons
 * sont donc des `<button>` — pas des liens — pour rester agnostiques du routeur.
 */

import { Button } from '@/components/ui/button';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface DataPaginationProps {
  currentPage: number;
  lastPage: number;
  total: number;
  /** Bornes de l'intervalle affiché (`from`/`to` du paginator). */
  from?: number | null;
  to?: number | null;
  onPageChange: (page: number) => void;
  /** Désactive les contrôles pendant un chargement. */
  disabled?: boolean;
  /** Nom de l'entité au pluriel, pour le résumé (« 24 annonces »). */
  itemLabel?: string;
  className?: string;
}

/**
 * Construit la fenêtre de pages : premières, dernières et voisines de la page
 * courante, avec des ellipses (`null`) pour les trous.
 */
function pageWindow(current: number, last: number): (number | null)[] {
  if (last <= 7) {
    return Array.from({ length: last }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, last, current]);

  for (const offset of [-1, 1]) {
    const page = current + offset;
    if (page > 1 && page < last) pages.add(page);
  }

  // Garde une largeur constante quand on est près d'un bord.
  if (current <= 3) [2, 3, 4].forEach((page) => pages.add(page));
  if (current >= last - 2) [last - 3, last - 2, last - 1].forEach((page) => pages.add(page));

  const sorted = [...pages].filter((page) => page >= 1 && page <= last).sort((a, b) => a - b);
  const result: (number | null)[] = [];

  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) result.push(null);
    result.push(page);
  });

  return result;
}

export function DataPagination({
  currentPage,
  lastPage,
  total,
  from,
  to,
  onPageChange,
  disabled = false,
  itemLabel = 'résultats',
  className,
}: DataPaginationProps) {
  if (lastPage <= 1) {
    // Une seule page : on ne garde que le décompte, utile en pied de tableau.
    return total > 0 ? (
      <p className={cn('text-xs text-muted-foreground', className)}>
        {formatNumber(total)} {itemLabel}
      </p>
    ) : null;
  }

  const pages = pageWindow(currentPage, lastPage);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-col items-center justify-between gap-3 sm:flex-row',
        className,
      )}
    >
      <p className="text-xs text-muted-foreground">
        {from && to ? (
          <>
            {formatNumber(from)}–{formatNumber(to)} sur {formatNumber(total)} {itemLabel}
          </>
        ) : (
          <>
            {formatNumber(total)} {itemLabel}
          </>
        )}
      </p>

      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Page précédente"
          disabled={disabled || currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          <ChevronLeftIcon />
        </Button>

        {pages.map((page, index) =>
          page === null ? (
            <span
              key={`gap-${index}`}
              aria-hidden
              className="px-1 text-sm text-muted-foreground"
            >
              …
            </span>
          ) : (
            <Button
              key={page}
              variant={page === currentPage ? 'outline' : 'ghost'}
              size="icon-sm"
              aria-label={`Page ${page}`}
              aria-current={page === currentPage ? 'page' : undefined}
              disabled={disabled}
              onClick={() => onPageChange(page)}
            >
              {page}
            </Button>
          ),
        )}

        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Page suivante"
          disabled={disabled || currentPage >= lastPage}
          onClick={() => onPageChange(currentPage + 1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
    </nav>
  );
}

export default DataPagination;
