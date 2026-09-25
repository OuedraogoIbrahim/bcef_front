/**
 * Enveloppes et primitives de réponse de l'API BCEF.
 *
 * Le backend Laravel renvoie deux formes distinctes :
 *  - une ressource simple : { data: T } (parfois accompagnée de `message`)
 *  - une liste paginée : le paginator brut de Laravel (data + meta au même niveau)
 */

/** Ressource unique enveloppée par une API Resource Laravel. */
export interface ApiResource<T> {
  data: T;
  message?: string;
}

/** Réponse d'action simple (approve, reject, toggle...). */
export interface ApiMessage<T = unknown> {
  message: string;
  data?: T;
}

/** Lien de pagination tel que sérialisé par le paginator Laravel. */
export interface PaginationLink {
  url: string | null;
  label: string;
  active: boolean;
}

/**
 * Paginator Laravel « brut » (length-aware), renvoyé notamment par
 * GET /v1/client/listings, GET /v1/provider/listings, etc.
 */
export interface Paginated<T> {
  data: T[];
  current_page: number;
  first_page_url: string | null;
  from: number | null;
  last_page: number;
  last_page_url: string | null;
  links: PaginationLink[];
  next_page_url: string | null;
  path: string;
  per_page: number;
  prev_page_url: string | null;
  to: number | null;
  total: number;
}

/** Corps d'une erreur de validation Laravel (HTTP 422). */
export interface ValidationErrorBody {
  message: string;
  errors: Record<string, string[]>;
}

/**
 * Codes d'erreur métier renvoyés par l'API en plus du statut HTTP
 * (voir `App\Support\ApiErrorCode` côté backend).
 *
 * Le statut seul est ambigu : un 403 peut être un rôle insuffisant comme un
 * compte désactivé, deux situations qui n'appellent pas le même écran.
 */
export const API_ERROR_CODE = {
  unauthenticated: 'UNAUTHENTICATED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  /** Compte désactivé par l'administrateur : session conservée, accès refusé. */
  accountDeactivated: 'ACCOUNT_DEACTIVATED',
  /** Compte valide, mais rattaché à un autre espace de connexion. */
  wrongSpace: 'WRONG_SPACE',
  forbiddenRole: 'FORBIDDEN_ROLE',
  lifetimeAccessRequired: 'LIFETIME_ACCESS_REQUIRED',
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODE)[keyof typeof API_ERROR_CODE];

/** Corps d'erreur générique (401, 403, 404, 500...). */
export interface ApiErrorBody {
  message: string;
  /** Présent sur les refus d'authentification et d'autorisation. */
  code?: ApiErrorCode | string;
  errors?: Record<string, string[]>;
}

/** Devise utilisée par la plateforme. */
export type Currency = 'XOF' | string;
