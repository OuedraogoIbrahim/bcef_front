/**
 * Conducteurs professionnels — liste filtrable.
 *
 * Même patron que le catalogue (`CatalogPage`) : les filtres vivent dans la
 * query string, une recherche est donc partageable et le retour arrière du
 * navigateur fonctionne. Contrairement au catalogue, **tous** les filtres et le
 * tri sont envoyés à l'API (`GET /v1/client/drivers`) — il n'y a pas de
 * traitement local, donc pas d'écart entre le total annoncé et la page reçue.
 *
 * Le vivier reste géré par l'administration : cette page expose une vue
 * réduite (ni notes internes, ni plan de charge) et le téléphone n'apparaît
 * qu'aux comptes ayant réglé l'accès à vie.
 *
 * Par défaut, **tous** les statuts sont affichés : un conducteur en mission
 * reste une information utile, et masquer le vivier derrière un filtre par
 * défaut donnerait une page vide sans expliquer pourquoi.
 */

import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FilterIcon,
  LockIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { DriverCard, DriverCardSkeleton } from '@/components/shared/driver-card';
import { EmptyState } from '@/components/shared/empty-state';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useSettings } from '@/context/settings-context';
import { useAsync } from '@/hooks/use-async';
import {
  DEFAULT_PER_PAGE,
  DRIVER_SORT_OPTIONS,
  DRIVER_STATUS_META,
  DRIVER_STATUS_ORDER,
  LICENSE_TYPE_OPTIONS,
  licenseBadgeLabel,
} from '@/lib/constants';
import type { DriverSort } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';
import type { DriverStatus } from '@/types/models';
import type { SelectOption } from '@/types/ui';

import { DriverFilters, hasActiveFilters } from './driver-filters';
import type { DriverFilterState } from './driver-filters';

const SORT_OPTIONS: SelectOption<DriverSort>[] = DRIVER_SORT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

/** Lit l'état des filtres depuis la query string. */
function readFilters(params: URLSearchParams): DriverFilterState {
  const status = params.get('statut');
  const license = params.get('permis');
  const sort = params.get('tri') as DriverSort | null;

  return {
    search: params.get('search') ?? '',
    status:
      status && DRIVER_STATUS_ORDER.includes(status as DriverStatus)
        ? (status as DriverStatus)
        : null,
    licenseType:
      license && LICENSE_TYPE_OPTIONS.some((option) => option.value === license)
        ? license
        : null,
    sort: sort && SORT_OPTIONS.some((option) => option.value === sort) ? sort : 'name_asc',
  };
}

/** Réécrit la query string, en omettant les valeurs par défaut. */
function writeFilters(state: DriverFilterState, page: number): URLSearchParams {
  const params = new URLSearchParams();

  if (state.search.trim()) params.set('search', state.search.trim());
  if (state.status) params.set('statut', state.status);
  if (state.licenseType) params.set('permis', state.licenseType);
  if (state.sort !== 'name_asc') params.set('tri', state.sort);
  if (page > 1) params.set('page', String(page));

  return params;
}

export function DriversPage() {
  const { platformName, supportEmail } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const page = Number(searchParams.get('page') ?? '1') || 1;

  const drivers = useAsync(
    (signal) =>
      catalogService.drivers(
        {
          search: filters.search.trim() || undefined,
          status: filters.status ?? undefined,
          license_type: filters.licenseType ?? undefined,
          sort: filters.sort,
          page,
          per_page: DEFAULT_PER_PAGE,
        },
        signal,
      ),
    [filters.search, filters.status, filters.licenseType, filters.sort, page],
  );

  /** Applique un correctif de filtre et revient page 1. */
  const patchFilters = useCallback(
    (patch: Partial<DriverFilterState>) => {
      setSearchParams(writeFilters({ ...filters, ...patch }, 1), { replace: true });
    },
    [filters, setSearchParams],
  );

  const resetFilters = useCallback(() => {
    setSearchParams(new URLSearchParams(), { replace: true });
  }, [setSearchParams]);

  const goToPage = useCallback(
    (next: number) => {
      setSearchParams(writeFilters(filters, next));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [filters, setSearchParams],
  );

  const paginator = drivers.data;
  const results = paginator?.data ?? [];
  const filtersActive = hasActiveFilters(filters);
  const unlockMessage = paginator?.contact_unlock_message;

  const panel = (
    <DriverFilters
      value={filters}
      onChange={patchFilters}
      onReset={resetFilters}
      showSort={false}
    />
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {/* ------------------------------------------------------------------ */}
      {/* Bandeau court                                                     */}
      {/* ------------------------------------------------------------------ */}
      <div className="mb-6 space-y-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
          Conducteurs professionnels
        </h1>
        <p className="text-sm text-muted-foreground">
          {drivers.isLoading
            ? 'Chargement du vivier…'
            : paginator
              ? `${formatNumber(paginator.total)} conducteurs${paginator.total > 1 ? 's' : ''} vérifié${paginator.total > 1 ? 's' : ''} par ${platformName} — permis et identité contrôlés avant l'entrée au vivier.`
              : 'Vivier indisponible'}
        </p>
      </div>

      {/* Invitation à activer, quand les téléphones sont masqués. */}
      {unlockMessage ? (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-brand-muted/40 px-4 py-3">
          <LockIcon className="size-4 shrink-0 text-brand-foreground" />
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
            {unlockMessage}
          </p>
          <Button
            size="sm"
            variant="outline"
            render={
              <Link
                to={`${paths.clientActivate}?redirect=${encodeURIComponent(paths.drivers)}`}
              />
            }
          >
            Activer mon accès
          </Button>
        </div>
      ) : null}

      <div className="flex gap-8">
        {/* Colonne de filtres — desktop uniquement. */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24 space-y-5">
            <div className="flex items-center gap-2">
              <SlidersHorizontalIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Filtrer</h2>
            </div>
            <Separator />
            {panel}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Barre d'outils : filtres mobiles, pastilles actives, tri. */}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger
                render={
                  <Button variant="outline" size="sm" className="lg:hidden">
                    <FilterIcon />
                    Filtrer
                    {filtersActive ? (
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5">
                        Actif
                      </Badge>
                    ) : null}
                  </Button>
                }
              />
              <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Filtrer les conducteurs</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">{panel}</div>
              </SheetContent>
            </Sheet>

            {filters.status ? (
              <Badge variant="secondary" className="h-7 gap-1 px-2">
                {DRIVER_STATUS_META[filters.status].label}
                <button
                  type="button"
                  onClick={() => patchFilters({ status: null })}
                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Afficher tous les statuts"
                >
                  ×
                </button>
              </Badge>
            ) : null}

            {filters.licenseType ? (
              <Badge variant="secondary" className="h-7 gap-1 px-2">
                {licenseBadgeLabel(filters.licenseType)}
                <button
                  type="button"
                  onClick={() => patchFilters({ licenseType: null })}
                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Retirer le filtre de permis"
                >
                  ×
                </button>
              </Badge>
            ) : null}

            <div className="ml-auto flex items-center gap-2">
              {drivers.isRefreshing ? (
                <Spinner className="size-4 text-muted-foreground" />
              ) : null}
              <SearchableSelect<DriverSort>
                options={SORT_OPTIONS}
                value={filters.sort}
                onValueChange={(sort) => patchFilters({ sort: sort ?? 'name_asc' })}
                clearable={false}
                aria-label="Trier les conducteurs"
                className="w-44"
              />
            </div>
          </div>

          {drivers.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <DriverCardSkeleton key={index} />
              ))}
            </div>
          ) : drivers.error ? (
            <EmptyState
              icon={SearchXIcon}
              title="Vivier indisponible"
              description={drivers.error}
              action={
                <Button size="sm" onClick={() => void drivers.reload()}>
                  Réessayer
                </Button>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              icon={SearchXIcon}
              title="Aucun conducteur ne correspond"
              description={
                filtersActive
                  ? 'Élargissez votre recherche en retirant un ou plusieurs filtres.'
                  : 'Aucun conducteur n’est référencé pour le moment.'
              }
              action={
                filtersActive ? (
                  <Button variant="outline" size="sm" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((driver) => (
                  <DriverCard key={driver.id} driver={driver} />
                ))}
              </div>

              {paginator ? (
                <DataPagination
                  className="mt-8"
                  currentPage={paginator.current_page}
                  lastPage={paginator.last_page}
                  total={paginator.total}
                  from={paginator.from}
                  to={paginator.to}
                  onPageChange={goToPage}
                  disabled={drivers.isRefreshing}
                  itemLabel="conducteurs"
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Conducteurs — candidature                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="mt-12 rounded-2xl border border-dashed bg-brand-muted/40 p-6 text-center sm:p-8">
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          Vous êtes conducteur professionnel ?
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Les candidatures sont enregistrées par notre équipe. Envoyez votre
          profil, votre catégorie de permis et vos disponibilités à{' '}
          <a
            href={`mailto:${supportEmail}`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {supportEmail}
          </a>
          .
        </p>
      </div>
    </div>
  );
}

export default DriversPage;
