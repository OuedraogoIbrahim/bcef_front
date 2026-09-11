/**
 * Types d'authentification. La plateforme expose trois espaces de connexion
 * distincts (client, fournisseur, admin), chacun avec sa propre route de login
 * et son propre nom de token Sanctum côté backend.
 */

import type { Role, RoleSlug, User } from './models';

/** Espace applicatif auquel appartient une session. */
export type AuthSpace = 'client' | 'provider' | 'admin';

/** Identifiants de connexion (identiques sur les trois espaces). */
export interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Charge utile d'inscription client.
 * ⚠️ Le backend attend `first_name`/`last_name`/`phone` — pas `name`
 * ni `account_type` comme indiqué dans FRONTEND.md.
 */
export interface RegisterPayload {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
}

/** Réponse des endpoints de login / register. */
export interface AuthResponse {
  message: string;
  token: string;
  user: User;
}

/** Session persistée localement. */
export interface AuthSession {
  token: string;
  space: AuthSpace;
  user: User;
}

/** Changement de mot de passe (les trois espaces). */
export interface ChangePasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}

/** Mise à jour du profil client. */
export interface UpdateProfilePayload {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
}

/** Rôles admissibles par espace, utilisé par les gardes de route. */
export const SPACE_ROLES: Record<AuthSpace, RoleSlug[]> = {
  client: ['client'],
  provider: ['vehicle_seller', 'appliance_seller', 'transporter', 'rental'],
  admin: ['admin'],
};

/**
 * Normalise les rôles d'un utilisateur en tableau de slugs.
 *
 * ⚠️ Les endpoints backend divergent : `/login` renvoie des slugs bruts
 * (`["admin"]`) tandis que `/me` renvoie des objets `Role` hydratés
 * (`[{ id, slug, permissions }]`). Toute comparaison de rôle doit passer par
 * ce helper, sinon `roles.includes('admin')` échoue face aux objets.
 */
export function toRoleSlugs(
  roles: (RoleSlug | string | Role)[] | null | undefined,
): string[] {
  if (!roles?.length) return [];

  return roles
    .map((role) => (typeof role === 'string' ? role : role?.slug))
    .filter((slug): slug is string => Boolean(slug));
}

/** Route de login de chaque espace. */
export const SPACE_LOGIN_PATH: Record<AuthSpace, string> = {
  client: '/connexion',
  provider: '/fournisseur/connexion',
  admin: '/admin/connexion',
};

/** Route d'accueil après connexion de chaque espace. */
export const SPACE_HOME_PATH: Record<AuthSpace, string> = {
  client: '/mon-compte',
  provider: '/fournisseur',
  admin: '/admin',
};
