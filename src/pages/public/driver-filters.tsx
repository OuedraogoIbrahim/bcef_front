/**
 * Panneau de filtres de la page chauffeurs.
 *
 * Purement contrôlé, comme `catalog-filters` : il reçoit l'état courant et
 * remonte les changements. La page reste seule responsable de la
 * synchronisation avec la query string, et le même panneau sert au tiroir
 * mobile comme à la colonne latérale desktop.
 */

import { SearchableSelect } from '@/components/shared/searchable-select';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  DRIVER_SORT_OPTIONS,
  DRIVER_STATUS_META,
  DRIVER_STATUS_ORDER,
  LICENSE_TYPE_OPTIONS,
} from '@/lib/constants';
import type { DriverSort } from '@/lib/constants';
import type { DriverStatus } from '@/types/models';
import type { SelectOption } from '@/types/ui';

/**
 * État complet des filtres, tel que porté par l'URL.
 *
 * `status: null` signifie « tous les statuts », et c'est la vue par défaut : le
 * vivier s'affiche en entier, un chauffeur en mission restant une information
 * utile. La disponibilité n'est qu'un filtre parmi les autres.
 */
export interface DriverFilterState {
  search: string;
  status: DriverStatus | null;
  licenseType: string | null;
  sort: DriverSort;
}

export const EMPTY_FILTERS: DriverFilterState = {
  search: '',
  status: null,
  licenseType: null,
  sort: 'name_asc',
};

/**
 * Vrai si au moins un filtre s'écarte de la vue par défaut (le tri ne compte
 * pas).
 */
export function hasActiveFilters(state: DriverFilterState): boolean {
  return (
    state.search.trim() !== '' ||
    state.status !== null ||
    state.licenseType !== null
  );
}

const STATUS_OPTIONS: SelectOption<DriverStatus>[] = DRIVER_STATUS_ORDER.map(
  (status) => ({
    value: status,
    label: DRIVER_STATUS_META[status].label,
  }),
);

const LICENSE_OPTIONS: SelectOption<string>[] = LICENSE_TYPE_OPTIONS.map(
  (license) => ({
    value: license.value,
    label: license.label,
  }),
);

const SORT_OPTIONS: SelectOption<DriverSort>[] = DRIVER_SORT_OPTIONS.map(
  (option) => ({
    value: option.value,
    label: option.label,
  }),
);

export interface DriverFiltersProps {
  value: DriverFilterState;
  onChange: (patch: Partial<DriverFilterState>) => void;
  onReset: () => void;
  /** Masque le tri (déjà présent dans la barre d'outils sur desktop). */
  showSort?: boolean;
}

export function DriverFilters({
  value,
  onChange,
  onReset,
  showSort = true,
}: DriverFiltersProps) {
  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel htmlFor="driver-filter-search">Recherche</FieldLabel>
        <Input
          id="driver-filter-search"
          value={value.search}
          onChange={(event) => onChange({ search: event.target.value })}
          placeholder="Nom ou prénom…"
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="driver-filter-status">Disponibilité</FieldLabel>
        <SearchableSelect<DriverStatus>
          id="driver-filter-status"
          options={STATUS_OPTIONS}
          value={value.status}
          onValueChange={(status) => onChange({ status })}
          placeholder="Tous les statuts"
        />
      </Field>

      <Separator />

      <Field>
        <FieldLabel htmlFor="driver-filter-license">Catégorie de permis</FieldLabel>
        <SearchableSelect<string>
          id="driver-filter-license"
          options={LICENSE_OPTIONS}
          value={value.licenseType}
          onValueChange={(licenseType) => onChange({ licenseType })}
          placeholder="Toutes les catégories"
          emptyMessage="Aucune catégorie."
        />
      </Field>

      {showSort ? (
        <Field>
          <FieldLabel htmlFor="driver-filter-sort">Trier par</FieldLabel>
          <SearchableSelect<DriverSort>
            id="driver-filter-sort"
            options={SORT_OPTIONS}
            value={value.sort}
            onValueChange={(sort) => onChange({ sort: sort ?? 'name_asc' })}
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

export default DriverFilters;
