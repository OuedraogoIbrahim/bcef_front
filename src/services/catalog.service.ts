/**
 * Catalogue public (`v1/client/listings`, `v1/client/categories`).
 *
 * Accessible sans authentification. Si un token client est présent, il est
 * injecté automatiquement : c'est ce qui débloque les coordonnées du
 * fournisseur sur le détail d'annonce quand le client a l'accès à vie.
 */

import apiClient from '@/lib/api-client';
import type { ApiResource, Paginated } from '@/types/api';
import type { Category, CategoryType, Listing } from '@/types/models';

/** Filtres réellement supportés par le contrôleur client. */
export interface CatalogFilters {
  category_id?: number;
  category_slug?: string;
  /** Nature de l'offre, filtrée sur la catégorie. */
  type?: CategoryType;
  price_min?: number;
  price_max?: number;
  price_period?: string;
  search?: string;
  /** Transport uniquement. */
  origin?: string;
  destination?: string;
  page?: number;
  per_page?: number;
}

/** Retire les valeurs vides pour ne pas polluer la query string. */
function cleanParams(params: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );
}

export const catalogService = {
  /** Annonces publiées, paginées (paginator Laravel brut). */
  async listings(
    filters: CatalogFilters = {},
    signal?: AbortSignal,
  ): Promise<Paginated<Listing>> {
    const { data } = await apiClient.get<Paginated<Listing>>('/client/listings', {
      params: cleanParams(filters),
      signal,
    });

    return data;
  },

  /**
   * Détail d'une annonce. Le backend ajoute `contact_info_locked` et masque
   * les coordonnées de l'entreprise tant que l'accès à vie n'est pas réglé.
   */
  async listing(id: number | string, signal?: AbortSignal): Promise<Listing> {
    const { data } = await apiClient.get<ApiResource<Listing>>(
      `/client/listings/${id}`,
      { signal },
    );

    return data.data;
  },

  /** Catégories actives, pour les filtres et les formulaires. */
  async categories(signal?: AbortSignal): Promise<Category[]> {
    const { data } = await apiClient.get<ApiResource<Category[]> | Category[]>(
      '/client/categories',
      { signal },
    );

    return Array.isArray(data) ? data : data.data;
  },

  /** Paramètres publics de la plateforme (nom, logo, contacts support). */
  async settings(signal?: AbortSignal): Promise<Record<string, any>> {
    const { data } = await apiClient.get<ApiResource<Record<string, any>>>(
      '/client/settings',
      { signal },
    );

    return data.data ?? {};
  },
};

export default catalogService;
