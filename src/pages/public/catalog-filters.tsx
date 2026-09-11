/**
 * Panneau de filtres du catalogue.
 *
 * Le composant est purement contrôlé : il reçoit l'état courant et remonte les
 * changements. Le catalogue reste ainsi seul responsable de la synchronisation
 * avec la query string, et le même panneau sert au tiroir mobile comme à la
 * colonne latérale desktop.
 */

import { SearchableSelect } from '@/components/shared/searchable-select';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group';
import { Separator } from '@/components/ui/separator';
import {
  CATEGORY_TYPE_PUBLIC_LABEL,
  CITY_OPTIONS,
  LISTING_SORT_OPTIONS,
  PRICE_PERIOD_LABEL,
} from '@/lib/constants';
import type { ListingSort } from '@/lib/constants';
import type { Category, CategoryType, PricePeriod } from '@/types/models';
import type { SelectOption } from '@/types/ui';

/** État complet des filtres, tel que porté par l'URL du catalogue. */
export interface CatalogFilterState {
  search: string;
  type: CategoryType | null;
  categoryId: number | null;
  city: string | null;
  priceMin: string;
  priceMax: string;
  pricePeriod: PricePeriod | null;
  sort: ListingSort;
}

export const EMPTY_FILTERS: CatalogFilterState = {
  search: '',
  type: null,
  categoryId: null,
  city: null,
  priceMin: '',
  priceMax: '',
  pricePeriod: null,
  sort: 'recent',
};

/** Vrai si au moins un filtre est actif (le tri ne compte pas). */
export function hasActiveFilters(state: CatalogFilterState): boolean {
  return (
    state.search.trim() !== '' ||
    state.type !== null ||
    state.categoryId !== null ||
    state.city !== null ||
    state.priceMin !== '' ||
    state.priceMax !== '' ||
    state.pricePeriod !== null
  );
}

const TYPE_OPTIONS: SelectOption<CategoryType>[] = (
  ['product', 'service', 'rental'] as CategoryType[]
).map((type) => ({ value: type, label: CATEGORY_TYPE_PUBLIC_LABEL[type] }));

const PERIOD_OPTIONS: SelectOption<PricePeriod>[] = (
  ['fixed', 'per_day', 'per_trip', 'estimate'] as PricePeriod[]
).map((period) => ({ value: period, label: PRICE_PERIOD_LABEL[period] }));

const SORT_OPTIONS: SelectOption<ListingSort>[] = LISTING_SORT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

export interface CatalogFiltersProps {
  value: CatalogFilterState;
  onChange: (patch: Partial<CatalogFilterState>) => void;
  onReset: () => void;
  /** Catégories chargées depuis l'API ; filtrées par nature si `type` est posé. */
  categories: Category[];
  /** Masque le tri (déjà présent dans la barre du catalogue sur desktop). */
  showSort?: boolean;
}

export function CatalogFilters({
  value,
  onChange,
  onReset,
  categories,
  showSort = true,
}: CatalogFiltersProps) {
  // La nature de l'offre est portée par la catégorie : restreindre la liste
  // évite de proposer une catégorie incompatible avec le filtre en cours.
  const visibleCategories = value.type
    ? categories.filter((category) => category.type === value.type)
    : categories;

  const categoryOptions: SelectOption<number>[] = visibleCategories.map((category) => ({
    value: category.id,
    label: category.name,
    description:
      category.listings_count !== undefined
        ? `${category.listings_count} annonce${category.listings_count > 1 ? 's' : ''}`
        : undefined,
  }));

  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel htmlFor="filter-search">Recherche</FieldLabel>
        <Input
          id="filter-search"
          value={value.search}
          onChange={(event) => onChange({ search: event.target.value })}
          placeholder="Marque, modèle, mot-clé…"
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="filter-type">Nature de l'offre</FieldLabel>
        <SearchableSelect<CategoryType>
          id="filter-type"
          options={TYPE_OPTIONS}
          value={value.type}
          // Changer de nature invalide la catégorie choisie.
          onValueChange={(type) => onChange({ type, categoryId: null })}
          placeholder="Toutes"
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="filter-category">Catégorie</FieldLabel>
        <SearchableSelect<number>
          id="filter-category"
          options={categoryOptions}
          value={value.categoryId}
          onValueChange={(categoryId) => onChange({ categoryId })}
          placeholder="Toutes les catégories"
          emptyMessage="Aucune catégorie."
        />
      </Field>

      <Separator />

      <Field>
        <FieldLabel>Budget (FCFA)</FieldLabel>
        <div className="flex items-center gap-2">
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText className="text-xs">Min</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              type="number"
              inputMode="numeric"
              min={0}
              value={value.priceMin}
              onChange={(event) => onChange({ priceMin: event.target.value })}
              placeholder="0"
              aria-label="Prix minimum"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText className="text-xs">Max</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              type="number"
              inputMode="numeric"
              min={0}
              value={value.priceMax}
              onChange={(event) => onChange({ priceMax: event.target.value })}
              placeholder="Sans limite"
              aria-label="Prix maximum"
            />
          </InputGroup>
        </div>
      </Field>

      <Field>
        <FieldLabel htmlFor="filter-period">Modalité tarifaire</FieldLabel>
        <SearchableSelect<PricePeriod>
          id="filter-period"
          options={PERIOD_OPTIONS}
          value={value.pricePeriod}
          onValueChange={(pricePeriod) => onChange({ pricePeriod })}
          placeholder="Toutes"
        />
      </Field>

      <Separator />

      <Field>
        <FieldLabel htmlFor="filter-city">Ville</FieldLabel>
        <SearchableSelect<string>
          id="filter-city"
          options={CITY_OPTIONS}
          value={value.city}
          onValueChange={(city) => onChange({ city })}
          placeholder="Tout le Burkina Faso"
          emptyMessage="Aucune ville."
        />
      </Field>

      {showSort ? (
        <Field>
          <FieldLabel htmlFor="filter-sort">Trier par</FieldLabel>
          <SearchableSelect<ListingSort>
            id="filter-sort"
            options={SORT_OPTIONS}
            value={value.sort}
            onValueChange={(sort) => onChange({ sort: sort ?? 'recent' })}
            clearable={false}
          />
        </Field>
      ) : null}

      <Button
        variant="outline"
        className="w-full"
        onClick={onReset}
        disabled={!hasActiveFilters(value)}
      >
        Réinitialiser les filtres
      </Button>
    </div>
  );
}

export default CatalogFilters;
