/**
 * Provider d'authentification.
 *
 * Une seule session est « active » par onglet, mais les tokens des trois
 * espaces cohabitent dans le stockage : un administrateur peut donc garder
 * son back-office ouvert dans un onglet et un compte client dans un autre.
 * Au montage, la session persistée est revalidée auprès de `auth/me` afin de
 * détecter un token révoqué et de rafraîchir `has_lifetime_access`.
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
import { isApiError } from '@/lib/api-client';
import type {
  AuthSpace,
  ChangePasswordPayload,
  LoginCredentials,
  RegisterPayload,
} from '@/types/auth';
import { SPACE_ROLES, toRoleSlugs } from '@/types/auth';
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

  const revalidated = useRef(false);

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
      })
      .catch((error: unknown) => {
        // 401/403 : token révoqué ou compte désactivé → on purge.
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
      setIsLoading(false);

      return response.user;
    },
    [],
  );

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    const response = await authService.register(payload);

    saveSession('client', response.token, response.user);
    setState({ space: 'client', user: response.user, token: response.token });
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

    const user = await authService.me(state.space);
    saveUser(state.space, user);
    setState((current) => ({ ...current, user }));

    return user;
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

  const hasRole = useCallback(
    (...candidates: (RoleSlug | string)[]) =>
      candidates.some((candidate) => roles.includes(candidate)),
    [roles],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      space: state.space,
      user: state.user,
      token: state.token,
      roles,
      role: roles[0] ?? null,
      isLoading,
      isAuthenticated: Boolean(state.token && state.user),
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
    }),
    [
      state,
      roles,
      isLoading,
      login,
      register,
      logout,
      changePassword,
      refreshUser,
      setUser,
      hasRole,
    ],
  );

  // Garde le stockage aligné quand l'utilisateur navigue d'un espace à l'autre.
  useEffect(() => {
    if (state.space) setActiveSpace(state.space);
  }, [state.space]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
