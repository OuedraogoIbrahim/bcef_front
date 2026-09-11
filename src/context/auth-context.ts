/**
 * Contrat du contexte d'authentification, isolé du provider pour que les
 * modules ne consommant que le hook n'importent pas le composant.
 */

import { createContext } from 'react';

import type {
  AuthSpace,
  ChangePasswordPayload,
  LoginCredentials,
  RegisterPayload,
} from '@/types/auth';
import type { RoleSlug, User } from '@/types/models';

export interface AuthContextValue {
  /** Espace de la session active dans cet onglet. */
  space: AuthSpace | null;
  user: User | null;
  token: string | null;
  /** Slugs de rôles de l'utilisateur connecté. */
  roles: (RoleSlug | string)[];
  /** Rôle principal, utilisé pour l'affichage et les redirections. */
  role: RoleSlug | string | null;

  /** Vrai tant que la session persistée n'a pas été revalidée auprès de l'API. */
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Le client a réglé l'accès à vie : les coordonnées lui sont visibles. */
  hasLifetimeAccess: boolean;

  isClient: boolean;
  isProvider: boolean;
  isAdmin: boolean;

  login: (space: AuthSpace, credentials: LoginCredentials) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: (space?: AuthSpace) => Promise<void>;
  changePassword: (payload: ChangePasswordPayload) => Promise<void>;

  /** Recharge le profil depuis l'API (après un paiement, un upload d'avatar…). */
  refreshUser: () => Promise<User | null>;
  /** Met à jour l'utilisateur en mémoire et dans le stockage local. */
  setUser: (user: User) => void;

  hasRole: (...roles: (RoleSlug | string)[]) => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
