/**
 * Espace client : paiements, activation de l'accès à vie, demandes de location.
 */

import apiClient, { isApiError } from '@/lib/api-client';
import type { ApiResource, Paginated } from '@/types/api';
import type { Payment, PaymentInitiation, RentalRequest } from '@/types/models';

export interface NewRentalRequestPayload {
  rental_listing_id: number;
  start_date: string;
  end_date: string;
  need_driver: boolean;
  notes?: string;
}

/** Erreur levée quand l'endpoint n'est pas encore livré par le backend. */
export class EndpointNotImplementedError extends Error {
  readonly endpoint: string;

  constructor(endpoint: string) {
    super(
      "Cette fonctionnalité n'est pas encore disponible côté serveur. " +
        'Contactez le support BCEF pour formuler votre demande.',
    );
    this.name = 'EndpointNotImplementedError';
    this.endpoint = endpoint;
  }
}

export const clientService = {
  /** Historique des paiements du client (paginator brut). */
  async payments(params: { page?: number; per_page?: number } = {}): Promise<
    Paginated<Payment>
  > {
    const { data } = await apiClient.get<Paginated<Payment>>('/client/payments', {
      params,
      space: 'client',
    });

    return data;
  },

  async payment(id: number | string): Promise<Payment> {
    const { data } = await apiClient.get<ApiResource<Payment>>(`/client/payments/${id}`, {
      space: 'client',
    });

    return data.data;
  },

  /**
   * Initie le paiement de l'accès à vie.
   *
   * Le backend répond 422 dans trois cas légitimes : compte déjà activé,
   * paiement déjà confirmé, ou paiement en attente à finaliser. Ce dernier cas
   * renvoie le paiement existant dans `data` — l'appelant doit donc traiter le
   * 422 comme une information, pas comme une erreur de saisie.
   */
  async activateAccount(payload: {
    payment_method?: string;
    phone_number?: string;
  } = {}): Promise<PaymentInitiation> {
    const { data } = await apiClient.post<PaymentInitiation>(
      '/client/payments/activate',
      payload,
      { space: 'client' },
    );

    return data;
  },

  /** Valide le paiement direct de l'accès à vie par Orange Money (numéro + OTP). */
  async gatewayActivate(payload: {
    phone: string;
    otp: string;
  }): Promise<{ message: string; data: Payment; user: any }> {
    const { data } = await apiClient.post<{ message: string; data: Payment; user: any }>(
      '/client/payments/gateway-activate',
      payload,
      { space: 'client' },
    );

    return data;
  },

  /* ------------------------------------------------------------------------ */
  /* Demandes de location — UI construite en amont de l'API                   */
  /* ------------------------------------------------------------------------ */

  /**
   * ⚠️ `POST /v1/client/rentals/requests` n'existe pas encore côté backend.
   * L'appel est tenté puis l'erreur 404 est traduite en message explicite
   * afin que le formulaire reste utilisable dès la livraison de l'endpoint.
   */
  async createRentalRequest(payload: NewRentalRequestPayload): Promise<RentalRequest> {
    try {
      const { data } = await apiClient.post<ApiResource<RentalRequest>>(
        '/client/rentals/requests',
        payload,
        { space: 'client' },
      );

      return data.data;
    } catch (error) {
      if (isApiError(error) && error.response?.status === 404) {
        throw new EndpointNotImplementedError('POST /v1/client/rentals/requests');
      }
      throw error;
    }
  },

  /** ⚠️ `GET /v1/client/rentals/my-requests` n'existe pas encore non plus. */
  async rentalRequests(): Promise<RentalRequest[]> {
    try {
      const { data } = await apiClient.get<
        ApiResource<RentalRequest[]> | Paginated<RentalRequest>
      >('/client/rentals/my-requests', { space: 'client' });

      return data.data;
    } catch (error) {
      if (isApiError(error) && error.response?.status === 404) {
        return [];
      }
      throw error;
    }
  },
};

export default clientService;
