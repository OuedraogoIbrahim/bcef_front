/**
 * Client HTTP unique de l'application.
 *
 * Particularités BCEF :
 *  - Les routes métier sont montées sous `v1/*` (et non `api/*`), voir
 *    bootstrap/app.php côté backend.
 *  - Trois espaces cohabitent (client, fournisseur, admin) : le token injecté
 *    est déduit du préfixe de l'URL appelée, ce qui évite d'envoyer un token
 *    admin sur une route client et inversement.
 *  - Un 401 purge la session de l'espace concerné et renvoie vers son login,
 *    en mémorisant l'URL d'origine pour y revenir après reconnexion.
 */

import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';

import { clearSession, getToken } from './auth-storage';
import type { AuthSpace } from '@/types/auth';
import { SPACE_LOGIN_PATH } from '@/types/auth';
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
 * ou `/client/...`. Par défaut, l'espace client (routes publiques du catalogue,
 * où un éventuel token client débloque les coordonnées fournisseur).
 */
export function resolveSpaceFromUrl(url?: string): AuthSpace {
  if (!url) return 'client';

  const path = url.replace(apiBaseUrl, '').replace(/^\/+/, '');

  if (path.startsWith('admin/')) return 'admin';
  if (path.startsWith('provider/')) return 'provider';
  return 'client';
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
    const space = config.space ?? resolveSpaceFromUrl(config.url);
    const token = getToken(space);

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  config.headers = headers;

  return config;
});

/* -------------------------------------------------------------------------- */
/* Intercepteur de réponse : gestion centralisée du 401                       */
/* -------------------------------------------------------------------------- */

/** Évite les redirections en rafale quand plusieurs requêtes échouent ensemble. */
let redirecting = false;

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    const config = error.config;
    const status = error.response?.status;

    if (status === 401 && config && !config.skipAuthRedirect) {
      const space = config.space ?? resolveSpaceFromUrl(config.url);

      // Une route publique du catalogue ne doit pas expulser un visiteur :
      // on se contente de purger un token devenu invalide.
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
