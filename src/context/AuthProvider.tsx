/**
 * Provider d'authentification.
 *
 * Une seule session est « active » par onglet, mais les tokens des trois
 * espaces cohabitent dans le stockage : un administrateur peut donc garder
 * son back-office ouvert dans un onglet et un compte client dans un autre.
 * Au montage, la session persistée est revalidée auprès de `auth/me` afin de
 * détecter un token révoqué et de rafraîchir `has_lifetime_access`.
 *
 * Cas particulier du compte désactivé : l'API répond 403 `ACCOUNT_DEACTIVATED`
 * à toutes les requêtes, y compris pour une personne déjà connectée. La session
 * n'est alors pas purgée — `isDeactivated` bascule, les gardes de route
 * affichent l'écran de compte suspendu et la déconnexion y reste possible.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { AuthContext } from './auth-context';
import type { AuthContextValue } from './auth-context';
import authService from '@/services/auth.service';
import {
  clearSession,
  getActiveSpace,
  getSession,
  saveSession,
  saveUser,
  setActiveSpace,
} from '@/lib/auth-storage';
import { isAccountDeactivatedError, isApiError } from '@/lib/api-client';
import { onAccountDeactivated } from '@/lib/session-events';
import type {
  AuthSpace,
  ChangePasswordPayload,
  LoginCredentials,
  RegisterPayload,
} from '@/types/auth';
import { isNonSystemRole, SPACE_ROLES, toPermissionSlugs, toRoleSlugs } from '@/types/auth';
import type { RoleSlug, User } from '@/types/models';

interface AuthState {
  space: AuthSpace | null;
  user: User | null;
  token: string | null;
}

const EMPTY_STATE: AuthState = { space: null, user: null, token: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const space = getActiveSpace();
    if (!space) return EMPTY_STATE;

    const session = getSession(space);
    if (!session) return EMPTY_STATE;

    return { space, user: session.user, token: session.token };
  });

  // La session locale sert d'affichage optimiste ; on la revalide juste après.
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getActiveSpace()));

  /**
   * Espace dont le compte a été désactivé côté serveur. Mémorisé par espace et
   * non par un simple booléen : un onglet peut porter une session admin encore
   * valide pendant qu'un token client désactivé traîne dans le stockage.
   */
  const [deactivatedSpace, setDeactivatedSpace] = useState<AuthSpace | null>(null);

  const revalidated = useRef(false);

  // N'importe quelle requête de l'application peut révéler la désactivation :
  // l'intercepteur HTTP la signale ici, sans purger la session.
  useEffect(
    () =>
      onAccountDeactivated((space) => {
        setDeactivatedSpace(space);
      }),
    [],
  );

  useEffect(() => {
    if (revalidated.current) return;
    revalidated.current = true;

    const space = state.space;
    if (!space || !state.token) {
      setIsLoading(false);
      return;
    }

    authService
      .me(space)
      .then((user) => {
        saveUser(space, user);
        setState((current) => ({ ...current, user }));
        setDeactivatedSpace((current) => (current === space ? null : current));
      })
      .catch((error: unknown) => {
        // Compte désactivé : on conserve volontairement la session pour que
        // l'écran dédié s'affiche et permette une déconnexion propre.
        // L'intercepteur a déjà basculé `deactivatedSpace`.
        if (isAccountDeactivatedError(error)) return;

        // 401 ou autre 403 : token révoqué ou droits retirés → on purge.
        const status = isApiError(error) ? error.response?.status : undefined;
        if (status === 401 || status === 403) {
          clearSession(space);
          setState(EMPTY_STATE);
        }
        // Erreur réseau : on conserve la session locale, l'API est peut-être
        // simplement injoignable.
      })
      .finally(() => {
        setIsLoading(false);
      });

    // `revalidated` garantit un unique appel : sous StrictMode le second
    // montage ressort en tête d'effet. Pas de drapeau `cancelled` — le provider
    // est monté à la racine et ne se démonte jamais ; l'ancien cleanup laissait
    // au contraire `isLoading` bloqué à `true` (loader infini au reload).
  }, [state.space, state.token]);

  const login = useCallback(
    async (space: AuthSpace, credentials: LoginCredentials): Promise<User> => {
      const response = await authService.login(space, credentials);

      saveSession(space, response.token, response.user);
      setState({ space, user: response.user, token: response.token });
      // Le backend refuse déjà la connexion d'un compte désactivé : arriver ici
      // signifie qu'il a été réactivé.
      setDeactivatedSpace((current) => (current === space ? null : current));
      setIsLoading(false);

      return response.user;
    },
    [],
  );

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    const response = await authService.register(payload);

    saveSession('client', response.token, response.user);
    setState({ space: 'client', user: response.user, token: response.token });
    setDeactivatedSpace((current) => (current === 'client' ? null : current));
    setIsLoading(false);

    return response.user;
  }, []);

  const logout = useCallback(
    async (space?: AuthSpace): Promise<void> => {
      const target = space ?? state.space;
      if (!target) return;

      try {
        await authService.logout(target);
      } catch {
        // Token déjà invalide côté serveur : la purge locale suffit.
      }

      clearSession(target);
      setDeactivatedSpace((current) => (current === target ? null : current));

      if (target === state.space) {
        setState(EMPTY_STATE);
      }
    },
    [state.space],
  );

  const changePassword = useCallback(
    async (payload: ChangePasswordPayload): Promise<void> => {
      if (!state.space) throw new Error('Aucune session active.');
      await authService.changePassword(state.space, payload);
    },
    [state.space],
  );

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!state.space) return null;

    try {
      const user = await authService.me(state.space);
      saveUser(state.space, user);
      setState((current) => ({ ...current, user }));

      return user;
    } catch (error) {
      if (isAccountDeactivatedError(error)) {
        setDeactivatedSpace(state.space);
      }
      throw error;
    }
  }, [state.space]);

  const setUser = useCallback(
    (user: User) => {
      if (!state.space) return;
      saveUser(state.space, user);
      setState((current) => ({ ...current, user }));
    },
    [state.space],
  );

  const roles = useMemo<(RoleSlug | string)[]>(() => {
    // `/login` renvoie des slugs, `/me` des objets `Role` : on normalise.
    const slugs = toRoleSlugs(state.user?.roles);
    if (slugs.length) return slugs;
    // `auth/me` ne renvoie pas toujours les rôles (ex. client) : repli sur l'espace.
    return state.space ? SPACE_ROLES[state.space] : [];
  }, [state.user, state.space]);

  const permissions = useMemo<string[]>(() => {
    return toPermissionSlugs(state.user?.roles);
  }, [state.user]);

  const hasRole = useCallback(
    (...candidates: (RoleSlug | string)[]) =>
      candidates.some((candidate) => {
        if (roles.includes(candidate)) return true;
        // Un rôle personnalisé non-système dispose de l'accès à l'espace administration
        if (candidate === 'admin' && roles.some(isNonSystemRole)) return true;
        return false;
      }),
    [roles],
  );

  const hasPermission = useCallback(
    (...candidates: string[]) => {
      // L'administrateur général possède toutes les permissions
      if (roles.includes('admin')) return true;
      if (!candidates.length) return true;
      return candidates.some((candidate) => permissions.includes(candidate));
    },
    [roles, permissions],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      space: state.space,
      user: state.user,
      token: state.token,
      roles,
      role: roles[0] ?? null,
      permissions,
      isLoading,
      isAuthenticated: Boolean(state.token && state.user),
      // Seule la désactivation de l'espace courant concerne l'écran affiché.
      isDeactivated: Boolean(state.space && deactivatedSpace === state.space),
      hasLifetimeAccess: Boolean(state.user?.has_lifetime_access),
      isClient: state.space === 'client',
      isProvider: state.space === 'provider',
      isAdmin: state.space === 'admin',
      login,
      register,
      logout,
      changePassword,
      refreshUser,
      setUser,
      hasRole,
      hasPermission,
    }),
    [
      state,
      roles,
      permissions,
      isLoading,
      deactivatedSpace,
      login,
      register,
      logout,
      changePassword,
      refreshUser,
      setUser,
      hasRole,
      hasPermission,
    ],
  );

  // Garde le stockage aligné quand l'utilisateur navigue d'un espace à l'autre.
  useEffect(() => {
    if (state.space) setActiveSpace(state.space);
  }, [state.space]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
