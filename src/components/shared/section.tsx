/**
 * Rythme vertical des pages publiques : une largeur maximale unique et un
 * en-tête de section optionnel, pour que l'accueil, le catalogue et les pages
 * éditoriales partagent la même trame.
 */

import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface SectionProps {
  children: ReactNode;
  /** Largeur du contenu ; `wide` pour les grilles d'annonces. */
  width?: 'default' | 'wide' | 'narrow';
  /** Fond alterné, pour séparer deux sections sans trait. */
  muted?: boolean;
  className?: string;
  id?: string;
}

const WIDTH_CLASS = {
  narrow: 'max-w-3xl',
  default: 'max-w-6xl',
  wide: 'max-w-7xl',
} as const;

export function Section({
  children,
  width = 'default',
  muted = false,
  className,
  id,
}: SectionProps) {
  return (
    <section id={id} className={cn(muted ? 'bg-muted/40' : undefined)}>
      <div
        className={cn(
          'mx-auto px-4 py-12 sm:py-16',
          WIDTH_CLASS[width],
          className,
        )}
      >
        {children}
      </div>
    </section>
  );
}

export interface SectionHeadingProps {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  /** Lien ou bouton aligné à droite sur desktop. */
  action?: ReactNode;
  /** Centre le bloc (sections éditoriales). */
  centered?: boolean;
  className?: string;
}

export function SectionHeading({
  title,
  description,
  eyebrow,
  action,
  centered = false,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        'mb-8 flex flex-col gap-3',
        centered
          ? 'items-center text-center'
          : 'sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="max-w-2xl space-y-2">
        {eyebrow ? (
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h2>
        {description ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export default Section;
