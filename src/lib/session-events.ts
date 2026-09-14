/**
 * Signaux de session émis par la couche HTTP.
 *
 * `api-client` détecte les refus qui concernent la session elle-même (compte
 * désactivé côté serveur) mais n'a pas accès au state React ; le provider
 * d'authentification s'abonne ici. Ce module minuscule évite l'import
 * circulaire `api-client` ↔ `AuthProvider`.
 */

import type { AuthSpace } from '@/types/auth';

/** Espace dont le compte vient d'être refusé pour désactivation. */
export type AccountDeactivatedListener = (space: AuthSpace) => void;

const listeners = new Set<AccountDeactivatedListener>();

/**
 * S'abonne aux désactivations de compte détectées par l'API.
 * Retourne la fonction de désabonnement (à rendre depuis un `useEffect`).
 */
export function onAccountDeactivated(
  listener: AccountDeactivatedListener,
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/** Diffuse la désactivation à tous les abonnés. */
export function emitAccountDeactivated(space: AuthSpace): void {
  listeners.forEach((listener) => {
    listener(space);
  });
}
