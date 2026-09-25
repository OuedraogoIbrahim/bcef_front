/**
 * Client HTTP unique de l'application.
 *
 * Particularités BCEF :
 *  - Les routes métier sont montées sous `v1/*` (et non `api/*`), voir
 *    bootstrap/app.php côté backend.
 *  - Trois espaces cohabitent (client, fournisseur, admin) : le token injecté
 *    est déduit du préfixe de l'URL appelée, ce qui évite d'envoyer un token
 *    admin sur une route client et inversement. Le catalogue (`client/*` en
 *    lecture) est ouvert aux trois espaces : à défaut de token client, on
 *    retombe sur celui de la session active pour qu'un fournisseur ou un
 *    administrateur connecté puisse le consulter.
 *  - Un 401 purge la session de l'espace concerné et renvoie vers son login,
 *    en mémorisant l'URL d'origine pour y revenir après reconnexion.
 *  - Un 403 `ACCOUNT_DEACTIVATED` ne purge rien : la session reste en place et
 *    le provider d'authentification bascule l'application sur son écran de
 *    compte suspendu.
 */

import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';

import { clearSession, getActiveSpace, getToken } from './auth-storage';
import { emitAccountDeactivated } from './session-events';
import type { AuthSpace } from '@/types/auth';
import { SPACE_LOGIN_PATH } from '@/types/auth';
import { API_ERROR_CODE } from '@/types/api';
import type { ApiErrorBody } from '@/types/api';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '');
const API_PREFIX = (import.meta.env.VITE_API_PREFIX ?? '/v1').replace(/\/+$/, '');
const STORAGE_URL = (
  import.meta.env.VITE_STORAGE_URL ?? `${API_URL}/storage`
).replace(/\/+$/, '');

export const apiBaseUrl = `${API_URL}${API_PREFIX}`;

/**
 * Les options `space`, `skipAuth` et `skipAuthRedirect` sont déclarées par
 * augmentation de module dans `src/types/axios.d.ts`, elles sont donc
 * disponibles directement sur AxiosRequestConfig.
 */
export type BcefRequestConfig = AxiosRequestConfig;

export const apiClient: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

/* -------------------------------------------------------------------------- */
/* Déduction de l'espace                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Déduit l'espace à partir du chemin appelé : `/admin/...`, `/provider/...`
 * ou `/client/...`. Par défaut, l'espace client (routes du catalogue, où le
 * token client débloque les coordonnées fournisseur).
 */
export function resolveSpaceFromUrl(url?: string): AuthSpace {
  if (!url) return 'client';

  const path = url.replace(apiBaseUrl, '').replace(/^\/+/, '');

  if (path.startsWith('admin/')) return 'admin';
  if (path.startsWith('provider/')) return 'provider';
  return 'client';
}

/**
 * Espace dont le token sera réellement envoyé.
 *
 * Le catalogue vit sous le préfixe `client/` mais n'est plus consultable sans
 * compte : un fournisseur ou un administrateur connecté n'a pas de token
 * client, on lui envoie donc celui de sa session active. Le repli ne s'applique
 * qu'à l'espace client — un appel `admin/*` ne doit jamais partir avec un token
 * fournisseur.
 */
function resolveEffectiveSpace(config: InternalAxiosRequestConfig): AuthSpace {
  if (config.space) return config.space;

  const space = resolveSpaceFromUrl(config.url);
  if (space !== 'client' || getToken(space)) return space;

  const active = getActiveSpace();

  return active && getToken(active) ? active : space;
}

/* -------------------------------------------------------------------------- */
/* Intercepteur de requête : injection du Bearer token                        */
/* -------------------------------------------------------------------------- */

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const headers =
    config.headers instanceof AxiosHeaders
      ? config.headers
      : new AxiosHeaders(config.headers);

  // Laisser Axios calculer le boundary multipart lui-même.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    headers.delete('Content-Type');
  }

  if (!config.skipAuth) {
    // Figé sur la requête : l'intercepteur de réponse doit purger l'espace
    // dont le token a effectivement été refusé.
    const space = resolveEffectiveSpace(config);
    config.space = space;

    const token = getToken(space);

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  config.headers = headers;

  return config;
});

/* -------------------------------------------------------------------------- */
/* Intercepteur de réponse : 401 et compte désactivé                          */
/* -------------------------------------------------------------------------- */

/** Évite les redirections en rafale quand plusieurs requêtes échouent ensemble. */
let redirecting = false;

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    const config = error.config;
    const status = error.response?.status;

    if (config && status === 403 && isAccountDeactivatedError(error)) {
      // Compte désactivé pendant la session : on garde volontairement le token
      // pour que l'écran dédié puisse s'afficher (et proposer une déconnexion
      // propre) au lieu d'une redirection anonyme vers le login.
      const space = config.space ?? resolveSpaceFromUrl(config.url);
      emitAccountDeactivated(space);

      return Promise.reject(error);
    }

    if (
      config &&
      status === 403 &&
      error.response?.data?.code === API_ERROR_CODE.lifetimeAccessRequired
    ) {
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/mon-compte/activation')) {
        window.location.assign('/mon-compte/activation');
      }

      return Promise.reject(error);
    }

    if (status === 401 && config && !config.skipAuthRedirect) {
      const space = config.space ?? resolveSpaceFromUrl(config.url);

      // Un appel effectué sans token (visiteur) ne doit pas déclencher de
      // redirection : on se contente de purger un token devenu invalide.
      const wasAuthenticated = Boolean(getToken(space));
      clearSession(space);

      if (wasAuthenticated && !redirecting && typeof window !== 'undefined') {
        redirecting = true;

        const loginPath = SPACE_LOGIN_PATH[space];
        const current = `${window.location.pathname}${window.location.search}`;

        if (!current.startsWith(loginPath)) {
          const redirect = encodeURIComponent(current);
          window.location.assign(`${loginPath}?redirect=${redirect}`);
        } else {
          redirecting = false;
        }
      }
    }

    return Promise.reject(error);
  },
);

/* -------------------------------------------------------------------------- */
/* Helpers d'extraction d'erreurs                                             */
/* -------------------------------------------------------------------------- */

export function isApiError(error: unknown): error is AxiosError<ApiErrorBody> {
  return axios.isAxiosError(error);
}

/** Code métier renvoyé par l'API, quand elle en fournit un. */
export function getErrorCode(error: unknown): string | undefined {
  return isApiError(error) ? error.response?.data?.code : undefined;
}

/**
 * Le compte existe et son token est valide, mais l'administrateur l'a
 * désactivé : l'application doit afficher son écran de compte suspendu.
 */
export function isAccountDeactivatedError(error: unknown): boolean {
  return (
    isApiError(error) &&
    error.response?.status === 403 &&
    error.response?.data?.code === API_ERROR_CODE.accountDeactivated
  );
}

/** Erreurs de validation Laravel (422), sous forme `{ champ: [messages] }`. */
export function getValidationErrors(error: unknown): Record<string, string[]> {
  if (isApiError(error) && error.response?.status === 422) {
    return error.response.data?.errors ?? {};
  }
  return {};
}

/** Message lisible à afficher dans un toast ou une alerte. */
export function getErrorMessage(
  error: unknown,
  fallback = 'Une erreur est survenue. Veuillez réessayer.',
): string {
  if (!isApiError(error)) {
    return error instanceof Error ? error.message : fallback;
  }

  if (error.code === 'ERR_NETWORK') {
    return 'Impossible de joindre le serveur. Vérifiez votre connexion.';
  }

  const data = error.response?.data;

  if (data?.errors) {
    const first = Object.values(data.errors)[0];
    if (Array.isArray(first) && first[0]) return first[0];
  }

  return data?.message ?? fallback;
}

/* -------------------------------------------------------------------------- */
/* URLs de fichiers                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Construit l'URL publique d'un fichier stocké (php artisan storage:link).
 * Accepte aussi bien `listings/1/photo.jpg` que `/storage/listings/...`
 * ou une URL absolue déjà complète.
 */
export function storageUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const clean = path.replace(/^\/+/, '').replace(/^storage\//, '');

  return `${STORAGE_URL}/${clean}`;
}

export default apiClient;
