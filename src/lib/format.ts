/**
 * Formatage des valeurs affichées : montants FCFA, dates, téléphones.
 */

import type { Currency } from '@/types/api';
import type { PricePeriod } from '@/types/models';

const LOCALE = 'fr-FR';

/** Convertit un décimal Laravel (souvent une chaîne) en nombre. */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Montant formaté à la burkinabè : « 18 500 000 FCFA ».
 * XOF n'a pas de décimales, on n'en affiche donc aucune.
 */
export function formatPrice(
  value: string | number | null | undefined,
  currency: Currency = 'XOF',
): string {
  const amount = toNumber(value);
  const formatted = new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: 0,
  }).format(amount);

  return `${formatted} ${currency === 'XOF' ? 'FCFA' : currency}`;
}

/** Version compacte pour les cartes et KPI : « 18,5 M FCFA ». */
export function formatPriceCompact(
  value: string | number | null | undefined,
  currency: Currency = 'XOF',
): string {
  const amount = toNumber(value);
  const suffix = currency === 'XOF' ? 'FCFA' : currency;

  if (amount >= 1_000_000) {
    const millions = new Intl.NumberFormat(LOCALE, {
      maximumFractionDigits: 1,
    }).format(amount / 1_000_000);
    return `${millions} M ${suffix}`;
  }

  if (amount >= 10_000) {
    const thousands = new Intl.NumberFormat(LOCALE, {
      maximumFractionDigits: 0,
    }).format(amount / 1000);
    return `${thousands} K ${suffix}`;
  }

  return formatPrice(amount, currency);
}

/** Nombre simple avec séparateurs de milliers. */
export function formatNumber(value: string | number | null | undefined): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(
    toNumber(value),
  );
}

/** Suffixe tarifaire affiché à côté du prix. */
export const PRICE_PERIOD_SUFFIX: Record<PricePeriod, string> = {
  fixed: '',
  per_day: '/ jour',
  per_trip: '/ trajet',
  estimate: 'sur devis',
};

/** Prix complet avec sa modalité : « 45 000 FCFA / jour ». */
export function formatPriceWithPeriod(
  value: string | number | null | undefined,
  period: PricePeriod = 'fixed',
  currency: Currency = 'XOF',
): string {
  if (period === 'estimate') {
    return 'Sur devis';
  }

  const suffix = PRICE_PERIOD_SUFFIX[period];
  return suffix ? `${formatPrice(value, currency)} ${suffix}` : formatPrice(value, currency);
}

/* -------------------------------------------------------------------------- */
/* Dates                                                                      */
/* -------------------------------------------------------------------------- */

function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** « 5 sept. 2026 » */
export function formatDate(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';

  return new Intl.DateTimeFormat(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** « 5 sept. 2026 à 14:32 » */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';

  return new Intl.DateTimeFormat(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Format attendu par les inputs date et l'API : « 2026-10-01 ». */
export function toDateInputValue(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '';

  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/** « il y a 3 jours », « dans 2 mois ». */
export function formatRelativeDate(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';

  const diffMs = date.getTime() - Date.now();
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 1000 * 60 * 60 * 24 * 365],
    ['month', 1000 * 60 * 60 * 24 * 30],
    ['day', 1000 * 60 * 60 * 24],
    ['hour', 1000 * 60 * 60],
    ['minute', 1000 * 60],
  ];

  for (const [unit, ms] of units) {
    if (Math.abs(diffMs) >= ms) {
      return rtf.format(Math.round(diffMs / ms), unit);
    }
  }

  return "à l'instant";
}

/** Nombre de jours entre deux dates, bornes incluses (durée de location). */
export function daysBetween(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
): number {
  const from = parseDate(start);
  const to = parseDate(end);
  if (!from || !to) return 0;

  const ms = to.setHours(0, 0, 0, 0) - from.setHours(0, 0, 0, 0);
  if (ms < 0) return 0;

  return Math.round(ms / (1000 * 60 * 60 * 24)) + 1;
}

/* -------------------------------------------------------------------------- */
/* Identité & contacts                                                        */
/* -------------------------------------------------------------------------- */

export function fullName(person?: {
  first_name?: string | null;
  last_name?: string | null;
} | null): string {
  if (!person) return '—';
  return [person.first_name, person.last_name].filter(Boolean).join(' ') || '—';
}

export function initials(person?: {
  first_name?: string | null;
  last_name?: string | null;
} | null): string {
  if (!person) return '?';

  const first = person.first_name?.trim()?.[0] ?? '';
  const last = person.last_name?.trim()?.[0] ?? '';

  return (first + last).toUpperCase() || '?';
}

/**
 * Numéro affichable : « +226 76 00 00 01 ».
 * Les numéros burkinabè sont sur 8 chiffres, indicatif +226.
 */
export function formatPhone(value?: string | null): string {
  if (!value) return '—';

  const digits = value.replace(/[^\d+]/g, '');
  const national = digits.replace(/^\+?226/, '');

  if (national.length === 8) {
    const groups = national.match(/.{1,2}/g) ?? [national];
    return `+226 ${groups.join(' ')}`;
  }

  return value;
}

/** Numéro au format international sans espaces, pour `tel:` et `wa.me`. */
export function toE164(value?: string | null, countryCode = '226'): string | null {
  if (!value) return null;

  const digits = value.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith(countryCode)) return digits;
  return `${countryCode}${digits}`;
}

export function telHref(value?: string | null): string | null {
  const e164 = toE164(value);
  return e164 ? `tel:+${e164}` : null;
}

export function whatsappHref(value?: string | null, message?: string): string | null {
  const e164 = toE164(value);
  if (!e164) return null;

  const base = `https://wa.me/${e164}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function mailtoHref(value?: string | null, subject?: string): string | null {
  if (!value) return null;
  return subject ? `mailto:${value}?subject=${encodeURIComponent(subject)}` : `mailto:${value}`;
}

/* -------------------------------------------------------------------------- */
/* Divers                                                                     */
/* -------------------------------------------------------------------------- */

/** Tronque proprement un texte long (descriptions de cartes). */
export function truncate(value: string | null | undefined, max = 120): string {
  if (!value) return '';
  if (value.length <= max) return value;

  return `${value.slice(0, max).trimEnd()}…`;
}

/** Poids de fichier lisible. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** Transforme un libellé en slug (clés d'attributs saisies librement). */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
