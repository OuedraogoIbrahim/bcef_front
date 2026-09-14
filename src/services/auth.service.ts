/**
 * Authentification des trois espaces.
 *
 * Chaque espace a ses propres routes : `v1/client/auth/*`, `v1/provider/auth/*`
 * et `v1/admin/auth/*`. Seul l'espace client expose une inscription publique
 * (les comptes fournisseurs sont créés par l'administrateur).
 */

import apiClient from '@/lib/api-client';
import type { ApiMessage, ApiResource } from '@/types/api';
import type {
  AuthResponse,
  AuthSpace,
  ChangePasswordPayload,
  LoginCredentials,
  RegisterPayload,
  UpdateProfilePayload,
} from '@/types/auth';
import type { User } from '@/types/models';

/** Racine des routes d'authentification d'un espace. */
const authRoot: Record<AuthSpace, string> = {
  client: '/client/auth',
  provider: '/provider/auth',
  admin: '/admin/auth',
};

export const authService = {
  /**
   * Connexion. `skipAuthRedirect` évite qu'un 401 « identifiants incorrects »
   * ne déclenche la redirection globale : l'erreur est traitée par le formulaire.
   */
  async login(space: AuthSpace, credentials: LoginCredentials): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>(
      `${authRoot[space]}/login`,
      credentials,
      { skipAuth: true, skipAuthRedirect: true, space },
    );

    return data;
  },

  /** Inscription client (espace client uniquement). */
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>(
      `${authRoot.client}/register`,
      payload,
      { skipAuth: true, skipAuthRedirect: true, space: 'client' },
    );

    return data;
  },

  /** Profil de l'utilisateur connecté. */
  async me(space: AuthSpace): Promise<User> {
    const { data } = await apiClient.get<ApiResource<User>>(`${authRoot[space]}/me`, {
      space,
    });

    return data.data;
  },

  /** Révoque le token courant côté serveur. */
  async logout(space: AuthSpace): Promise<void> {
    await apiClient.post(`${authRoot[space]}/logout`, undefined, {
      space,
      skipAuthRedirect: true,
    });
  },

  async changePassword(
    space: AuthSpace,
    payload: ChangePasswordPayload,
  ): Promise<ApiMessage> {
    const newPassword = payload.new_password || payload.password;
    const confirmation =
      payload.new_password_confirmation || payload.password_confirmation;

    const { data } = await apiClient.put<ApiMessage>(
      `${authRoot[space]}/change-password`,
      {
        current_password: payload.current_password,
        password: newPassword,
        password_confirmation: confirmation,
        new_password: newPassword,
        new_password_confirmation: confirmation,
      },
      { space },
    );

    return data;
  },

  /** Mise à jour du profil client (`PUT /v1/client/profile`). */
  async updateClientProfile(payload: UpdateProfilePayload): Promise<User> {
    const { data } = await apiClient.put<ApiResource<User>>('/client/profile', payload, {
      space: 'client',
    });

    return data.data;
  },

  /** Upload de l'avatar client (`POST /v1/client/profile/avatar`). */
  async uploadClientAvatar(file: File): Promise<User> {
    const form = new FormData();
    form.append('avatar', file);

    const { data } = await apiClient.post<ApiResource<User>>(
      '/client/profile/avatar',
      form,
      { space: 'client' },
    );

    return data.data;
  },
};

export default authService;
