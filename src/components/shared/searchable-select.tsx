/**
 * Select recherchable — le select unique de toute l'application BCEF.
 *
 * Construit sur le `Combobox` de Shadcn/Base UI (il n'existe pas de composant
 * `select-searchable` dans ce registre : le select recherchable, c'est le
 * combobox). L'API expose une liste d'options plates ou groupées, une valeur
 * contrôlée et un état invalide, ce qui la rend directement branchable sur
 * React Hook Form et sur les erreurs 422 du backend.
 */

import { useId, useMemo } from 'react';

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from '@/components/ui/combobox';
import { cn } from '@/lib/utils';
import type { SelectOption, SelectOptionGroup } from '@/types/ui';

/** Valeur interne : le combobox manipule les options, pas des scalaires. */
type OptionValue = string | number;

export interface SearchableSelectProps<T extends OptionValue = string> {
  /** Options plates ou groupées (les groupes affichent un intitulé). */
  options: SelectOption<T>[] | SelectOptionGroup<T>[];
  value: T | null | undefined;
  onValueChange: (value: T | null) => void;
  placeholder?: string;
  /** Message affiché quand la recherche ne remonte rien. */
  emptyMessage?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Marque le champ en erreur (aria-invalid + anneau destructif). */
  invalid?: boolean;
  /** Affiche la croix de réinitialisation. */
  clearable?: boolean;
  name?: string;
  id?: string;
  className?: string;
  /** Classe appliquée au popup, utile pour élargir une liste dense. */
  contentClassName?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

function isGrouped<T extends OptionValue>(
  options: SelectOption<T>[] | SelectOptionGroup<T>[],
): options is SelectOptionGroup<T>[] {
  return options.length > 0 && 'options' in options[0];
}

/** Aplatit les groupes pour retrouver une option depuis sa valeur. */
function flatten<T extends OptionValue>(
  options: SelectOption<T>[] | SelectOptionGroup<T>[],
): SelectOption<T>[] {
  return isGrouped(options) ? options.flatMap((group) => group.options) : options;
}

function OptionRow<T extends OptionValue>({ option }: { option: SelectOption<T> }) {
  return (
    <ComboboxItem value={option} disabled={option.disabled} className="py-1.5">
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{option.label}</span>
        {option.description ? (
          <span className="truncate text-xs text-muted-foreground">
            {option.description}
          </span>
        ) : null}
      </span>
    </ComboboxItem>
  );
}

export function SearchableSelect<T extends OptionValue = string>({
  options,
  value,
  onValueChange,
  placeholder = 'Sélectionner…',
  emptyMessage = 'Aucun résultat.',
  disabled = false,
  readOnly = false,
  required = false,
  invalid = false,
  clearable = true,
  name,
  id,
  className,
  contentClassName,
  ...aria
}: SearchableSelectProps<T>) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;

  const flat = useMemo(() => flatten(options), [options]);

  /** L'option sélectionnée, retrouvée par valeur (et non par référence). */
  const selected = useMemo(
    () => flat.find((option) => option.value === value) ?? null,
    [flat, value],
  );

  return (
    <Combobox<SelectOption<T>>
      items={flat}
      value={selected}
      onValueChange={(next) => onValueChange(next ? next.value : null)}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => String(option.value)}
      isItemEqualToValue={(a, b) => a.value === b.value}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      name={name}
      id={inputId}
      autoHighlight
    >
      <ComboboxInput
        id={inputId}
        placeholder={placeholder}
        disabled={disabled}
        showClear={clearable && !disabled && !readOnly && selected !== null}
        aria-invalid={invalid || undefined}
        className={cn('w-full', className)}
        {...aria}
      />

      <ComboboxContent className={contentClassName}>
        <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
        <ComboboxList>
          {isGrouped(options)
            ? options.map((group) => (
                <ComboboxGroup key={group.label}>
                  <ComboboxLabel>{group.label}</ComboboxLabel>
                  {group.options.map((option) => (
                    <OptionRow key={String(option.value)} option={option} />
                  ))}
                </ComboboxGroup>
              ))
            : options.map((option) => (
                <OptionRow key={String(option.value)} option={option} />
              ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

export default SearchableSelect;
