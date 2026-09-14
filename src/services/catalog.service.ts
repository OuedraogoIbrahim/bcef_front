/**
 * Catalogue (`v1/client/listings`, `v1/client/categories`, `v1/client/drivers`).
 *
 * Réservé aux comptes authentifiés, tous espaces confondus : à défaut de token
 * client, `api-client` envoie celui de la session active (fournisseur ou
 * administrateur). Le token client débloque en plus les coordonnées du
 * fournisseur sur le détail d'annonce quand l'accès à vie est réglé, et le
 * téléphone des chauffeurs.
 *
 * Seul `settings` reste ouvert : il habille les écrans de connexion avant
 * qu'un token n'existe.
 */

import apiClient from '@/lib/api-client';
import type { DriverSort } from '@/lib/constants';
import type { ApiResource, Paginated } from '@/types/api';
import type {
  Category,
  CategoryType,
  DriverStatus,
  Listing,
  PublicDriver,
} from '@/types/models';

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

/** Filtres acceptés par `GET /v1/client/drivers`. */
export interface DriverFilters {
  status?: DriverStatus;
  /** Catégorie de permis, cherchée dans le JSON `license_types`. */
  license_type?: string;
  /** Nom ou prénom — le téléphone n'est pas interrogeable. */
  search?: string;
  sort?: DriverSort;
  page?: number;
  per_page?: number;
}

/**
 * Page de chauffeurs. Le paginator porte en plus `contact_unlock_message`
 * quand les téléphones sont masqués, pour le bandeau d'invitation.
 */
export type PaginatedDrivers = Paginated<PublicDriver> & {
  contact_unlock_message?: string;
};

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

  /**
   * Vivier de chauffeurs, paginé. Le backend masque le téléphone
   * (`phone: null`, `contact_info_locked: true`) tant que l'accès à vie n'est
   * pas réglé, et ne sert jamais les notes internes.
   */
  async drivers(
    filters: DriverFilters = {},
    signal?: AbortSignal,
  ): Promise<PaginatedDrivers> {
    const { data } = await apiClient.get<PaginatedDrivers>('/client/drivers', {
      params: cleanParams(filters),
      signal,
    });

    return data;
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
