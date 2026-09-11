/** Types partagés par les composants d'interface. */

/** Variantes du composant Badge (voir components/ui/badge.tsx). */
export type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'destructive'
  | 'outline'
  | 'ghost'
  | 'link';

/** Option générique d'un select / combobox. */
export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

/** Groupe d'options pour les selects segmentés. */
export interface SelectOptionGroup<T extends string | number = string> {
  label: string;
  options: SelectOption<T>[];
}
