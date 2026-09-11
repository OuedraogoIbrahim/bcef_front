/**
 * Persistance de la session dans le localStorage.
 *
 * Les trois espaces (client, fournisseur, admin) partagent le même navigateur :
 * chaque espace stocke donc son token sous une clé propre, ce qui permet
 * d'ouvrir un back-office admin et un compte client sans se déconnecter.
 */

import type { AuthSession, AuthSpace } from '@/types/auth';
import type { User } from '@/types/models';

const PREFIX = 'bcef';

/** Espace en cours d'utilisation dans cet onglet (dernier espace connecté). */
const ACTIVE_SPACE_KEY = `${PREFIX}.active_space`;

function tokenKey(space: AuthSpace): string {
  return `${PREFIX}.${space}.token`;
}

function userKey(space: AuthSpace): string {
  return `${PREFIX}.${space}.user`;
}

/** Le localStorage peut lever (mode privé, quotas) : on ne casse jamais l'app. */
function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible : la session reste en mémoire uniquement */
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function getToken(space: AuthSpace): string | null {
  return safeGet(tokenKey(space));
}

export function getUser(space: AuthSpace): User | null {
  const raw = safeGet(userKey(space));
  if (!raw) return null;

  try {
    return JSON.parse(raw) as User;
  } catch {
    safeRemove(userKey(space));
    return null;
  }
}

export function getSession(space: AuthSpace): AuthSession | null {
  const token = getToken(space);
  const user = getUser(space);
  if (!token || !user) return null;

  return { token, user, space };
}

export function saveSession(space: AuthSpace, token: string, user: User): void {
  safeSet(tokenKey(space), token);
  safeSet(userKey(space), JSON.stringify(user));
  safeSet(ACTIVE_SPACE_KEY, space);
}

export function saveUser(space: AuthSpace, user: User): void {
  safeSet(userKey(space), JSON.stringify(user));
}

export function clearSession(space: AuthSpace): void {
  safeRemove(tokenKey(space));
  safeRemove(userKey(space));

  if (getActiveSpace() === space) {
    safeRemove(ACTIVE_SPACE_KEY);
  }
}

export function clearAllSessions(): void {
  (['client', 'provider', 'admin'] as AuthSpace[]).forEach(clearSession);
  safeRemove(ACTIVE_SPACE_KEY);
}

export function getActiveSpace(): AuthSpace | null {
  const value = safeGet(ACTIVE_SPACE_KEY);
  if (value === 'client' || value === 'provider' || value === 'admin') {
    return value;
  }
  return null;
}

export function setActiveSpace(space: AuthSpace): void {
  safeSet(ACTIVE_SPACE_KEY, space);
}
