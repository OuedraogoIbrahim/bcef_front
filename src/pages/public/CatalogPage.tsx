/**
 * Catalogue public.
 *
 * Les filtres vivent dans la query string : une recherche est partageable et
 * le retour arrière du navigateur fonctionne. Répartition des responsabilités :
 *
 *  - `search`, `type`, `category_id`, `price_min`, `price_max`, `price_period`
 *    sont envoyés à l'API (`GET /v1/client/listings`) ;
 *  - `ville` et le tri sont appliqués localement — le backend n'expose pas
 *    encore de filtre géographique ni de paramètre de tri. Ils portent donc sur
 *    la page reçue, ce que l'interface signale explicitement.
 */

import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FilterIcon,
  LayoutGridIcon,
  MapPinIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { ListingCard, ListingCardSkeleton } from '@/components/shared/listing-card';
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
import { useAsync } from '@/hooks/use-async';
import {
  DEFAULT_PER_PAGE,
  LISTING_SORT_OPTIONS,
  CATEGORY_TYPE_PUBLIC_LABEL,
} from '@/lib/constants';
import type { ListingSort } from '@/lib/constants';
import { formatNumber, toNumber } from '@/lib/format';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';
import type { CategoryType, Listing, PricePeriod } from '@/types/models';
import type { SelectOption } from '@/types/ui';

import { CatalogFilters, hasActiveFilters } from './catalog-filters';
import type { CatalogFilterState } from './catalog-filters';

const SORT_OPTIONS: SelectOption<ListingSort>[] = LISTING_SORT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

/** Lit l'état des filtres depuis la query string. */
function readFilters(params: URLSearchParams): CatalogFilterState {
  const category = params.get('categorie');
  const sort = params.get('tri') as ListingSort | null;

  return {
    search: params.get('search') ?? '',
    type: (params.get('type') as CategoryType | null) ?? null,
    categoryId: category ? Number(category) : null,
    city: params.get('ville'),
    priceMin: params.get('prix_min') ?? '',
    priceMax: params.get('prix_max') ?? '',
    pricePeriod: (params.get('periode') as PricePeriod | null) ?? null,
    sort: sort && SORT_OPTIONS.some((option) => option.value === sort) ? sort : 'recent',
  };
}

/** Réécrit la query string, en omettant les valeurs par défaut. */
function writeFilters(state: CatalogFilterState, page: number): URLSearchParams {
  const params = new URLSearchParams();

  if (state.search.trim()) params.set('search', state.search.trim());
  if (state.type) params.set('type', state.type);
  if (state.categoryId) params.set('categorie', String(state.categoryId));
  if (state.city) params.set('ville', state.city);
  if (state.priceMin) params.set('prix_min', state.priceMin);
  if (state.priceMax) params.set('prix_max', state.priceMax);
  if (state.pricePeriod) params.set('periode', state.pricePeriod);
  if (state.sort !== 'recent') params.set('tri', state.sort);
  if (page > 1) params.set('page', String(page));

  return params;
}

/** Tri local d'une page d'annonces. */
function sortListings(listings: Listing[], sort: ListingSort): Listing[] {
  if (sort === 'recent') return listings;

  const sorted = [...listings];

  if (sort === 'title_asc') {
    return sorted.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  }

  return sorted.sort((a, b) => {
    const diff = toNumber(a.price) - toNumber(b.price);
    return sort === 'price_asc' ? diff : -diff;
  });
}

/** Ville rattachée à une annonce : celle de l'entreprise, ou l'origine du trajet. */
function listingCity(listing: Listing): string | null {
  return listing.user?.company?.city ?? listing.origin ?? null;
}

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const page = Number(searchParams.get('page') ?? '1') || 1;

  const categories = useAsync((signal) => catalogService.categories(signal), []);

  const listings = useAsync(
    (signal) =>
      catalogService.listings(
        {
          search: filters.search.trim() || undefined,
          type: filters.type ?? undefined,
          category_id: filters.categoryId ?? undefined,
          price_min: filters.priceMin ? Number(filters.priceMin) : undefined,
          price_max: filters.priceMax ? Number(filters.priceMax) : undefined,
          price_period: filters.pricePeriod ?? undefined,
          page,
          per_page: DEFAULT_PER_PAGE,
        },
        signal,
      ),
    [
      filters.search,
      filters.type,
      filters.categoryId,
      filters.priceMin,
      filters.priceMax,
      filters.pricePeriod,
      page,
    ],
  );

  /** Applique un correctif de filtre et revient page 1. */
  const patchFilters = useCallback(
    (patch: Partial<CatalogFilterState>) => {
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

  const paginator = listings.data;
  const results = useMemo(() => {
    const items = paginator?.data ?? [];
    const scoped = filters.city
      ? items.filter((listing) => listingCity(listing) === filters.city)
      : items;

    return sortListings(scoped, filters.sort);
  }, [paginator, filters.city, filters.sort]);

  /** Nombre masqué par le filtre local, pour ne pas laisser croire à un bug. */
  const hiddenByCity = (paginator?.data.length ?? 0) - results.length;
  const filtersActive = hasActiveFilters(filters);

  const panel = (
    <CatalogFilters
      value={filters}
      onChange={patchFilters}
      onReset={resetFilters}
      categories={categories.data ?? []}
      showSort={false}
    />
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 space-y-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
          Annonces
        </h1>
        <p className="text-sm text-muted-foreground">
          {listings.isLoading
            ? 'Chargement du catalogue…'
            : paginator
              ? `${formatNumber(paginator.total)} annonce${paginator.total > 1 ? 's' : ''} publiée${paginator.total > 1 ? 's' : ''}`
              : 'Catalogue indisponible'}
        </p>
      </div>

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
          {/* Barre d'outils : filtres mobiles, tri, pastilles de filtres actifs. */}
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
                  <SheetTitle>Filtrer les annonces</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">{panel}</div>
              </SheetContent>
            </Sheet>

            {filters.city ? (
              <Badge variant="secondary" className="h-7 gap-1 px-2">
                <MapPinIcon className="size-3" />
                {filters.city}
                <button
                  type="button"
                  onClick={() => patchFilters({ city: null })}
                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Retirer le filtre de ville"
                >
                  ×
                </button>
              </Badge>
            ) : null}

            {filters.type ? (
              <Badge variant="secondary" className="h-7 gap-1 px-2">
                {CATEGORY_TYPE_PUBLIC_LABEL[filters.type]}
                <button
                  type="button"
                  onClick={() => patchFilters({ type: null, categoryId: null })}
                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Retirer le filtre de nature"
                >
                  ×
                </button>
              </Badge>
            ) : null}

            <div className="ml-auto flex items-center gap-2">
              {listings.isRefreshing ? (
                <Spinner className="size-4 text-muted-foreground" />
              ) : null}
              <SearchableSelect<ListingSort>
                options={SORT_OPTIONS}
                value={filters.sort}
                onValueChange={(sort) => patchFilters({ sort: sort ?? 'recent' })}
                clearable={false}
                aria-label="Trier les annonces"
                className="w-44"
              />
            </div>
          </div>

          {listings.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <ListingCardSkeleton key={index} />
              ))}
            </div>
          ) : listings.error ? (
            <EmptyState
              icon={SearchXIcon}
              title="Catalogue indisponible"
              description={listings.error}
              action={
                <Button size="sm" onClick={() => void listings.reload()}>
                  Réessayer
                </Button>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              icon={SearchXIcon}
              title="Aucune annonce ne correspond"
              description={
                filtersActive
                  ? 'Élargissez votre recherche en retirant un ou plusieurs filtres.'
                  : 'Les premières annonces apparaîtront ici dès leur publication.'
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
                {results.map((listing) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    to={paths.listing(listing.id)}
                  />
                ))}
              </div>

              {/* Le filtre de ville s'applique à la page reçue : on le dit. */}
              {hiddenByCity > 0 ? (
                <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <LayoutGridIcon className="size-3.5" />
                  {hiddenByCity} annonce{hiddenByCity > 1 ? 's' : ''} de cette page
                  masquée{hiddenByCity > 1 ? 's' : ''} par le filtre de ville.
                </p>
              ) : null}

              {paginator ? (
                <DataPagination
                  className="mt-8"
                  currentPage={paginator.current_page}
                  lastPage={paginator.last_page}
                  total={paginator.total}
                  from={paginator.from}
                  to={paginator.to}
                  onPageChange={goToPage}
                  disabled={listings.isRefreshing}
                  itemLabel="annonces"
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default CatalogPage;
