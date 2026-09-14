/**
 * Espace fournisseur : entreprise, vérification d'identité (KYC), annonces,
 * paiements des frais de publication et documents administratifs.
 */

import apiClient from '@/lib/api-client';
import type { ApiMessage, ApiResource, Paginated } from '@/types/api';
import type {
  Category,
  Company,
  DocumentAssignment,
  IdentityDocument,
  IdentityDocumentType,
  Listing,
  ListingAttributes,
  ListingImage,
  ListingStatus,
  Payment,
  PaymentInitiation,
  PricePeriod,
} from '@/types/models';

const SPACE = 'provider' as const;

/* -------------------------------------------------------------------------- */
/* Charges utiles                                                             */
/* -------------------------------------------------------------------------- */

export interface CompanyPayload {
  company_name: string;
  email?: string | null;
  contact_1: string;
  contact_2?: string | null;
  whatsapp_contact?: string | null;
  address?: string | null;
  city?: string | null;
  description?: string | null;
}

/**
 * KYC = pièce d'identité du dirigeant.
 *
 * Flux en deux étapes :
 *   1. POST /v1/provider/kyc        → déclarer type + numéro (sans fichier)
 *   2. POST /v1/provider/kyc/file   → uploader le scan de la pièce
 */
export interface KycPayload {
  document_type: IdentityDocumentType;
  document_number: string;
  expires_at?: string | null;
}

export interface ListingPayload {
  category_id: number;
  title: string;
  description: string;
  price: number;
  price_period: PricePeriod;
  /** Transport uniquement. */
  origin?: string | null;
  destination?: string | null;
  cargo_type?: string | null;
  attributes?: ListingAttributes;
}

export interface ProviderListingFilters {
  status?: ListingStatus;
  category_id?: number;
  search?: string;
  page?: number;
  per_page?: number;
}

export const providerService = {
  /* ---------------------------------------------------------------------- */
  /* Entreprise                                                            */
  /* ---------------------------------------------------------------------- */

  async company(): Promise<Company | null> {
    const { data } = await apiClient.get<ApiResource<Company | null>>(
      '/provider/company',
      { space: SPACE },
    );

    return data.data;
  },

  async createCompany(payload: CompanyPayload): Promise<Company> {
    const { data } = await apiClient.post<ApiResource<Company>>(
      '/provider/company',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateCompany(payload: CompanyPayload): Promise<Company> {
    const { data } = await apiClient.put<ApiResource<Company>>(
      '/provider/company',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async uploadCompanyLogo(file: File): Promise<Company> {
    const form = new FormData();
    form.append('logo', file);

    const { data } = await apiClient.post<ApiResource<Company>>(
      '/provider/company/logo',
      form,
      { space: SPACE },
    );

    return data.data;
  },

  /* ---------------------------------------------------------------------- */
  /* Vérification d'identité (KYC)                                         */
  /* ---------------------------------------------------------------------- */

  async kyc(): Promise<IdentityDocument | null> {
    const { data } = await apiClient.get<ApiResource<IdentityDocument | null>>(
      '/provider/kyc',
      { space: SPACE },
    );

    return data.data;
  },

  /** Étape 1 : informations de la pièce d'identité. */
  async submitKyc(payload: KycPayload): Promise<IdentityDocument> {
    const { data } = await apiClient.post<ApiResource<IdentityDocument>>(
      '/provider/kyc',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  /**
   * Étape 2 : upload du scan de la pièce (recto ou verso).
   */
  async uploadKycFile(
    file: File,
    side: 'front' | 'back' = 'front',
  ): Promise<{ file_uploaded: boolean; side: string; status: string }> {
    const form = new FormData();
    form.append('file', file);
    form.append('side', side);

    const { data } = await apiClient.post<
      ApiResource<{ file_uploaded: boolean; side: string; status: string }>
    >('/provider/kyc/file', form, { space: SPACE });

    return data.data;
  },

  /* ---------------------------------------------------------------------- */
  /* Annonces                                                              */
  /* ---------------------------------------------------------------------- */

  /**
   * Catégories ouvertes à son activité, pour le formulaire d'annonce.
   *
   * ⚠️ Ne pas utiliser `catalogService.categories()` ici : il renvoie **toutes**
   * les catégories actives, alors que l'API refuse à la validation toute
   * catégorie hors du périmètre du rôle (un vendeur de véhicules ne publie pas
   * d'électroménager). La liste vient donc du serveur, qui reste seul détenteur
   * de la correspondance rôle → catégorie.
   */
  async categories(signal?: AbortSignal): Promise<Category[]> {
    const { data } = await apiClient.get<ApiResource<Category[]>>(
      '/provider/categories',
      { space: SPACE, signal },
    );

    return data.data;
  },

  async listings(filters: ProviderListingFilters = {}): Promise<Paginated<Listing>> {
    const { data } = await apiClient.get<Paginated<Listing>>('/provider/listings', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async listing(id: number | string): Promise<Listing> {
    const { data } = await apiClient.get<ApiResource<Listing>>(
      `/provider/listings/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  /** Étape 1 de la création : données JSON → statut `pending_validation`. */
  async createListing(payload: ListingPayload): Promise<Listing> {
    const { data } = await apiClient.post<ApiResource<Listing>>(
      '/provider/listings',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  /**
   * Modification. Le backend n'autorise l'édition qu'en statut `draft` ou
   * `rejected` ; une annonce rejetée repasse alors en `pending_validation`.
   */
  async updateListing(
    id: number | string,
    payload: Partial<ListingPayload>,
  ): Promise<Listing> {
    const { data } = await apiClient.put<ApiResource<Listing>>(
      `/provider/listings/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async deleteListing(id: number | string): Promise<void> {
    await apiClient.delete(`/provider/listings/${id}`, { space: SPACE });
  },

  /**
   * Étape 2 de la création : 1 à 10 images (jpg, png, webp — 5 Mo max).
   * Renvoie les images créées, pas l'annonce.
   */
  async uploadListingImages(
    id: number | string,
    files: File[],
    primaryIndex = 0,
  ): Promise<ListingImage[]> {
    const form = new FormData();
    files.forEach((file) => form.append('images[]', file));
    form.append('primary_index', String(primaryIndex));

    const { data } = await apiClient.post<ApiResource<ListingImage[]>>(
      `/provider/listings/${id}/images`,
      form,
      { space: SPACE },
    );

    return data.data;
  },

  async deleteListingImage(
    listingId: number | string,
    imageId: number | string,
  ): Promise<void> {
    await apiClient.delete(`/provider/listings/${listingId}/images/${imageId}`, {
      space: SPACE,
    });
  },

  /* ---------------------------------------------------------------------- */
  /* Paiements des frais de publication                                    */
  /* ---------------------------------------------------------------------- */

  async payments(params: { page?: number; per_page?: number } = {}): Promise<
    Paginated<Payment>
  > {
    const { data } = await apiClient.get<Paginated<Payment>>('/provider/payments', {
      params,
      space: SPACE,
    });

    return data;
  },

  async payment(id: number | string): Promise<Payment> {
    const { data } = await apiClient.get<ApiResource<Payment>>(
      `/provider/payments/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  /**
   * Règle les frais de publication d'une annonce validée.
   * ⚠️ La route est `POST /v1/provider/payments/initiate` avec `{ listing_id }`
   * et non `POST /provider/listings/{id}/pay`. L'annonce doit être en
   * `awaiting_payment`.
   */
  async payPublicationFee(listingId: number): Promise<PaymentInitiation> {
    const { data } = await apiClient.post<PaymentInitiation>(
      '/provider/payments/initiate',
      { listing_id: listingId },
      { space: SPACE },
    );

    return data;
  },

  /** Valide le paiement direct par Orange Money (numéro + OTP). */
  async gatewayPayPublicationFee(payload: {
    listing_id: number;
    phone: string;
    otp: string;
  }): Promise<{ message: string; data: Payment; listing: Listing }> {
    const { data } = await apiClient.post<{ message: string; data: Payment; listing: Listing }>(
      '/provider/payments/gateway-pay',
      payload,
      { space: SPACE },
    );

    return data;
  },

  /* ---------------------------------------------------------------------- */
  /* Documents administratifs assignés par l'admin                         */
  /* ---------------------------------------------------------------------- */

  async documents(): Promise<Paginated<DocumentAssignment>> {
    const { data } = await apiClient.get<Paginated<DocumentAssignment>>(
      '/provider/documents',
      { space: SPACE },
    );

    return data;
  },

  async document(id: number | string): Promise<DocumentAssignment> {
    const { data } = await apiClient.get<ApiResource<DocumentAssignment>>(
      `/provider/documents/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  /**
   * Dépose la note de réponse. Le champ suit le nommage de la base
   * (`response_notes`, au pluriel) : l'API valide sur ce nom exact et renvoie
   * ses erreurs 422 sous cette clé.
   */
  async respondToDocument(
    id: number | string,
    payload: { response_notes?: string },
  ): Promise<ApiMessage<DocumentAssignment>> {
    const { data } = await apiClient.post<ApiMessage<DocumentAssignment>>(
      `/provider/documents/${id}/respond`,
      payload,
      { space: SPACE },
    );

    return data;
  },

  async respondToDocumentWithFile(
    id: number | string,
    file: File,
  ): Promise<ApiMessage<DocumentAssignment>> {
    const form = new FormData();
    form.append('file', file);

    const { data } = await apiClient.post<ApiMessage<DocumentAssignment>>(
      `/provider/documents/${id}/respond/file`,
      form,
      { space: SPACE },
    );

    return data;
  },
};

export default providerService;
