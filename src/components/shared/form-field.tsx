/**
 * Enveloppe de champ de formulaire.
 *
 * Uniformise libellé / aide / erreur, et accepte indifféremment une erreur
 * React Hook Form ou le tableau de messages d'un 422 Laravel — les deux
 * sources d'erreur de l'application arrivent donc au même endroit.
 */

import { useId } from 'react';
import type { ReactNode } from 'react';

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { cn } from '@/lib/utils';

/** Erreur acceptée : message brut, liste de messages (422) ou objet RHF. */
export type FieldErrorInput =
  | string
  | string[]
  | { message?: string }
  | undefined
  | null;

/** Normalise vers la forme attendue par `FieldError`. */
export function toFieldErrors(error: FieldErrorInput): Array<{ message?: string }> {
  if (!error) return [];
  if (typeof error === 'string') return [{ message: error }];
  if (Array.isArray(error)) return error.map((message) => ({ message }));

  return error.message ? [{ message: error.message }] : [];
}

export interface FormFieldProps {
  label?: ReactNode;
  /** Ajoute l'astérisque et l'attribut `aria-required` au contenu. */
  required?: boolean;
  description?: ReactNode;
  error?: FieldErrorInput;
  /** Reçoit les attributs à répandre sur le contrôle (id, aria-*). */
  children: ReactNode | ((props: ControlProps) => ReactNode);
  orientation?: 'vertical' | 'horizontal' | 'responsive';
  className?: string;
  htmlFor?: string;
}

export interface ControlProps {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
  'aria-required': true | undefined;
}

export function FormField({
  label,
  required = false,
  description,
  error,
  children,
  orientation = 'vertical',
  className,
  htmlFor,
}: FormFieldProps) {
  const autoId = useId();
  const id = htmlFor ?? autoId;
  const descriptionId = description ? `${id}-description` : undefined;

  const errors = toFieldErrors(error);
  const invalid = errors.length > 0;

  const controlProps: ControlProps = {
    id,
    'aria-invalid': invalid || undefined,
    'aria-describedby': descriptionId,
    'aria-required': required || undefined,
  };

  return (
    <Field
      orientation={orientation}
      data-invalid={invalid || undefined}
      className={cn(className)}
    >
      {label ? (
        <FieldLabel htmlFor={id}>
          {label}
          {required ? (
            <span aria-hidden className="text-destructive">
              *
            </span>
          ) : null}
        </FieldLabel>
      ) : null}

      {typeof children === 'function' ? children(controlProps) : children}

      {description ? (
        <FieldDescription id={descriptionId}>{description}</FieldDescription>
      ) : null}

      <FieldError errors={errors} />
    </Field>
  );
}

export default FormField;
