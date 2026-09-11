/**
 * Offres de location (flotte BCEF et partenaires).
 *
 * Les locations ne sont pas un modèle à part côté backend : ce sont des annonces
 * rattachées à une catégorie de type `rental`, créées par l'administration et
 * publiées sans validation ni frais.
 *
 * ⚠️ `GET /v1/admin/listings` filtre par `category_id`, **pas** par type de
 * catégorie. Deux régimes, donc :
 *  - une catégorie de location choisie → filtrage serveur et pagination exacte ;
 *  - « toutes les locations » → on récupère un lot large puis on filtre côté
 *    client sur `category.type === 'rental'`, et la page le dit explicitement
 *    plutôt que d'afficher un compteur faux.
 */

import { Link, useSearchParams } from 'react-router-dom';
import {
  CarFrontIcon,
  HandshakeIcon,
  InfoIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { ListingCard, ListingCardSkeleton } from '@/components/shared/listing-card';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAsync } from '@/hooks/use-async';
import { OWNER_TYPE_LABEL } from '@/lib/constants';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { OwnerType } from '@/types/models';
import type { SelectOption } from '@/types/ui';

/** Lot analysé côté client quand aucune catégorie précise n'est choisie. */
const SCAN_SIZE = 100;
const PER_PAGE = 12;

const OWNER_OPTIONS: SelectOption<OwnerType>[] = (
  Object.keys(OWNER_TYPE_LABEL) as OwnerType[]
).map((value) => ({ value, label: OWNER_TYPE_LABEL[value] }));

export function RentalsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const categoryParam = Number(searchParams.get('category_id'));
  const categoryId =
    Number.isFinite(categoryParam) && categoryParam > 0 ? categoryParam : null;

  const ownerParam = searchParams.get('owner_type');
  const ownerType = OWNER_OPTIONS.some((option) => option.value === ownerParam)
    ? (ownerParam as OwnerType)
    : null;

  const categoriesRequest = useAsync(
    () => adminService.categories({ type: 'rental' }),
    [],
  );

  const request = useAsync(
    () =>
      adminService.listings(
        categoryId !== null
          ? { category_id: categoryId, page, per_page: PER_PAGE }
          : { per_page: SCAN_SIZE },
      ),
    [categoryId, page],
  );

  const updateParams = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') params.delete(key);
      else params.set(key, value);
    }

    if (!('page' in changes)) params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const goToPage = (next: number) =>
    updateParams({ page: next <= 1 ? null : String(next) });

  const categoryOptions: SelectOption<number>[] = (
    categoriesRequest.data ?? []
  ).map((category) => ({ value: category.id, label: category.name }));

  /**
   * Filtrage : sur type de catégorie quand la sélection est large, puis sur le
   * propriétaire (BCEF / partenaire), qu'aucun paramètre d'API ne couvre.
   */
  const rentals = (request.data?.data ?? [])
    .filter(
      (listing) =>
        categoryId !== null || listing.category?.type === 'rental',
    )
    .filter((listing) => ownerType === null || listing.owner_type === ownerType);

  const isScanning = categoryId === null;
  const hasFilters = categoryId !== null || ownerType !== null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offres de location"
        description="Le parc proposé à la location, qu'il appartienne à BCEF ou à un partenaire."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              render={<Link to={paths.adminRentalPartners} />}
            >
              <HandshakeIcon />
              Partenaires
            </Button>
            <Button render={<Link to={paths.adminListingNew} />}>
              <PlusIcon />
              Nouvelle offre
            </Button>
          </div>
        }
      />

      <Alert>
        <InfoIcon />
        <AlertTitle>Publication immédiate</AlertTitle>
        <AlertDescription>
          Une offre créée ici est diffusée dès l'enregistrement : ni validation ni
          frais de publication, contrairement aux annonces des fournisseurs.
        </AlertDescription>
      </Alert>

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <div className="w-56">
          <SearchableSelect<number>
            options={categoryOptions}
            value={categoryId}
            onValueChange={(next) =>
              updateParams({ category_id: next === null ? null : String(next) })
            }
            placeholder="Toutes les locations"
            emptyMessage="Aucune catégorie de location."
            disabled={categoriesRequest.isLoading}
            clearable
            aria-label="Filtrer par catégorie de location"
          />
        </div>

        <div className="w-48">
          <SearchableSelect<OwnerType>
            options={OWNER_OPTIONS}
            value={ownerType}
            onValueChange={(next) => updateParams({ owner_type: next })}
            placeholder="Tous les propriétaires"
            emptyMessage="Aucun choix."
            clearable
            aria-label="Filtrer par propriétaire"
          />
        </div>

        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateParams({ category_id: null, owner_type: null })}
          >
            <XIcon />
            Réinitialiser
          </Button>
        ) : null}

        <span className="ml-auto text-xs text-muted-foreground">
          {isScanning
            ? `${rentals.length} offre(s) parmi les ${SCAN_SIZE} annonces les plus récentes`
            : `${rentals.length} offre(s) sur cette page`}
        </span>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Liste                                                             */}
      {/* ------------------------------------------------------------------ */}
      {request.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ListingCardSkeleton key={index} />
          ))}
        </div>
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={CarFrontIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : rentals.length === 0 ? (
        <EmptyState
          title="Aucune offre de location"
          description={
            hasFilters
              ? 'Aucune offre ne correspond à ces filtres.'
              : "Créez une offre en choisissant une catégorie de type « Location ». Sans catégorie de location, commencez par en créer une."
          }
          icon={CarFrontIcon}
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => updateParams({ category_id: null, owner_type: null })}
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <Button render={<Link to={paths.adminListingNew} />}>
                  <PlusIcon />
                  Nouvelle offre
                </Button>
                <Button variant="outline" render={<Link to={paths.adminCategories} />}>
                  Gérer les catégories
                </Button>
              </div>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rentals.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                to={paths.adminListing(listing.id)}
                showStatus
                footer={
                  <div className="flex flex-wrap items-center gap-2">
                    {listing.owner_type ? (
                      <Badge variant="outline" className="text-[0.7rem]">
                        {OWNER_TYPE_LABEL[listing.owner_type]}
                      </Badge>
                    ) : null}
                    {listing.rental_partner ? (
                      <span className="truncate text-xs text-muted-foreground">
                        {listing.rental_partner.name}
                      </span>
                    ) : null}
                  </div>
                }
              />
            ))}
          </div>

          {/* La pagination n'a de sens que lorsque le filtrage est fait par le
              serveur : sur un lot analysé côté client, elle mentirait. */}
          {!isScanning && request.data ? (
            <DataPagination
              currentPage={request.data.current_page}
              lastPage={request.data.last_page}
              total={request.data.total}
              from={request.data.from}
              to={request.data.to}
              onPageChange={goToPage}
              disabled={request.isRefreshing}
              itemLabel="offres"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

export default RentalsPage;
