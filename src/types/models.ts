/**
 * Types métier BCEF, dérivés des modèles Eloquent et des migrations réelles
 * du backend (et non de la documentation, qui diverge par endroits).
 */

import type { Currency } from './api';

/* -------------------------------------------------------------------------- */
/* Rôles & permissions                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Slugs de rôles, tels que semés par RolePermissionSeeder.
 *
 * Il n'existe pas de rôle « loueur » : les offres de location sont publiées
 * par l'administration (permission `publish_rental`) pour le compte de BCEF ou
 * d'un partenaire loueur.
 */
export type RoleSlug =
  | 'admin'
  | 'vehicle_seller'
  | 'appliance_seller'
  | 'transporter'
  | 'client';

/** Rôles autorisés à se connecter sur l'espace fournisseur. */
export const PROVIDER_ROLES: RoleSlug[] = [
  'vehicle_seller',
  'appliance_seller',
  'transporter',
];

export interface Permission {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Role {
  id: number;
  name: string;
  slug: RoleSlug | string;
  description?: string | null;
  permissions?: Permission[];
  users_count?: number;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Utilisateur                                                                */
/* -------------------------------------------------------------------------- */

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  avatar?: string | null;
  has_lifetime_access: boolean;
  is_identity_verified?: boolean;
  is_active?: boolean;
  email_verified_at?: string | null;
  /**
   * `/login` renvoie des slugs (`["admin"]`), `/me` des objets `Role` hydratés.
   * Passer par `toRoleSlugs()` avant toute comparaison.
   */
  roles?: (RoleSlug | string | Role)[];
  company?: Company | null;
  payments_count?: number;
  latest_identity_document?: IdentityDocument | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

/** Utilisateur tel que renvoyé dans les listes admin (rôles hydratés). */
export interface AdminUser extends Omit<User, 'roles'> {
  roles?: Role[] | (RoleSlug | string)[];
}

/* -------------------------------------------------------------------------- */
/* Entreprise (fournisseur)                                                   */
/* -------------------------------------------------------------------------- */

export interface Company {
  id: number;
  user_id: number;
  company_name: string;
  email?: string | null;
  /** Masqué (null) tant que le client n'a pas l'accès à vie. */
  contact_1: string | null;
  contact_2?: string | null;
  whatsapp_contact?: string | null;
  address?: string | null;
  city?: string | null;
  logo?: string | null;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Catégories                                                                 */
/* -------------------------------------------------------------------------- */

/** Nature de l'offre, portée par la catégorie (et non par l'annonce). */
export type CategoryType = 'product' | 'service' | 'rental';

export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  type: CategoryType;
  is_active: boolean;
  is_system?: boolean;
  listings_count?: number;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Annonces                                                                   */
/* -------------------------------------------------------------------------- */

/** Cycle de vie d'une annonce. */
export type ListingStatus =
  | 'draft'
  | 'pending_validation'
  | 'awaiting_payment'
  | 'published'
  | 'rejected'
  | 'archived';

/** Modalité tarifaire. */
export type PricePeriod = 'fixed' | 'per_day' | 'per_trip' | 'estimate';

/** Propriétaire du véhicule pour les offres de location. */
export type OwnerType = 'bcef' | 'partner';

export interface ListingImage {
  id: number;
  listing_id: number;
  /** Chemin relatif dans le disque `public` (à passer à `storageUrl()`). */
  image_path: string;
  is_primary: boolean;
  sort_order?: number | null;
  created_at?: string;
  updated_at?: string;
}

/**
 * Attributs libres (colonne JSON). Les clés dépendent de la catégorie :
 * véhicules (brand, model, year, mileage...), électroménager, transport...
 */
export type ListingAttributes = Record<string, string | number | boolean | null>;

export interface Listing {
  id: number;
  user_id: number;
  category_id: number;
  title: string;
  slug?: string | null;
  description: string;
  price: string | number;
  price_period: PricePeriod;
  /** Transport uniquement. */
  origin?: string | null;
  destination?: string | null;
  cargo_type?: string | null;
  attributes?: ListingAttributes | null;
  status: ListingStatus;
  rejection_reason?: string | null;
  owner_type?: OwnerType | null;
  rental_partner_id?: number | null;
  /** Frais de publication calculés à la validation admin. */
  publication_fee?: string | number | null;
  validated_at?: string | null;
  published_at?: string | null;
  expires_at?: string | null;

  // Relations éventuellement chargées
  category?: Category;
  user?: User;
  images?: ListingImage[];
  rental_partner?: RentalPartner | null;

  /** Ajouté par le contrôleur client sur le détail d'annonce. */
  contact_info_locked?: boolean;
  contact_unlock_message?: string;

  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Paiements                                                                  */
/* -------------------------------------------------------------------------- */

export type PaymentType = 'provider_publication_fee' | 'client_lifetime_access';

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'cancelled';

export interface Payment {
  id: number;
  user_id: number;
  listing_id?: number | null;
  type: PaymentType;
  amount: string | number;
  currency: Currency;
  status: PaymentStatus;
  is_manual: boolean;
  payment_method?: string | null;
  transaction_reference?: string | null;
  proof_file_path?: string | null;
  paid_at?: string | null;
  recorded_by?: number | null;
  admin_notes?: string | null;
  user?: User;
  listing?: Listing;
  created_at?: string;
  updated_at?: string;
}

/** Instructions de paiement manuel renvoyées quand la passerelle est inactive. */
export interface ManualPaymentInstructions {
  amount: string | number;
  currency: Currency;
  method?: string;
  orange_number?: string | null;
  account_name?: string | null;
  reference?: string | null;
  note?: string | null;
}

/**
 * Réponse d'initiation de paiement, mode passerelle ou mode manuel.
 * Discriminée par `mode`.
 */
export type PaymentInitiation =
  | {
      message: string;
      mode: 'gateway';
      amount?: string | number;
      currency?: Currency;
      payment_url?: string;
      user_phone?: string;
      method?: string;
      data?: Payment;
      listing?: { id: number; title: string; fee: string | number };
    }
  | {
      message: string;
      mode: 'manual';
      instructions: ManualPaymentInstructions;
      data?: Payment;
      listing?: { id: number; title: string; fee: string | number };
    };

/* -------------------------------------------------------------------------- */
/* KYC — pièce d'identité                                                     */
/* -------------------------------------------------------------------------- */

export type IdentityDocumentType = 'cnib' | 'passport';

export type IdentityDocumentStatus = 'pending' | 'approved' | 'rejected';

export interface IdentityDocument {
  id: number;
  user_id: number;
  document_type: IdentityDocumentType;
  document_number?: string | null;
  front_file_path?: string | null;
  back_file_path?: string | null;
  status: IdentityDocumentStatus;
  rejection_reason?: string | null;
  verified_by?: number | null;
  verified_at?: string | null;
  user?: User;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Chauffeurs & affectations (admin)                                          */
/* -------------------------------------------------------------------------- */

export type DriverStatus = 'available' | 'on_mission' | 'inactive';

/** Types de permis (colonne JSON `license_types`). */
export type LicenseType = string;

export interface Driver {
  id: number;
  first_name: string;
  last_name: string;
  phone: string;
  license_types: LicenseType[];
  status: DriverStatus;
  experience_years?: number | null;
  internal_notes?: string | null;
  assignments_count?: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

/**
 * Chauffeur tel que servi par `GET /v1/client/drivers` (page /chauffeurs).
 *
 * Vue restreinte du vivier : `internal_notes` et le plan de charge ne sortent
 * jamais côté client, et le téléphone vaut `null` tant que l'accès à vie n'est
 * pas réglé — d'où `contact_info_locked`, qui distingue « pas de numéro
 * renseigné » de « numéro masqué ».
 */
export interface PublicDriver
  extends Omit<
    Driver,
    'phone' | 'internal_notes' | 'assignments_count' | 'deleted_at'
  > {
  phone: string | null;
  contact_info_locked?: boolean;
}

export type AssignmentType = 'rental_mission' | 'company_hiring';

export type DriverAssignmentStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface DriverAssignment {
  id: number;
  driver_id: number;
  client_id: number;
  listing_id?: number | null;
  assignment_type: AssignmentType;
  start_date: string;
  end_date?: string | null;
  status: DriverAssignmentStatus;
  internal_notes?: string | null;
  driver?: Driver;
  client?: User;
  listing?: Listing;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Partenaires de location & tarifs de publication (admin)                    */
/* -------------------------------------------------------------------------- */

export interface RentalPartner {
  id: number;
  name: string;
  contact_1?: string | null;
  contact_2?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  commission_rate?: string | number | null;
  internal_notes?: string | null;
  is_active: boolean;
  listings_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface PublicationRate {
  id: number;
  role_id: number;
  amount: string | number;
  currency?: Currency;
  role?: Role;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Documents administratifs & assignations (admin ↔ fournisseur)              */
/* -------------------------------------------------------------------------- */

export interface AdminDocument {
  id: number;
  title: string;
  description?: string | null;
  file_path?: string | null;
  requires_response?: boolean;
  assignments_count?: number;
  created_at?: string;
  updated_at?: string;
}

/**
 * Cycle de vie d'une assignation, tel que la base le stocke :
 * `sent` (transmis, réponse attendue) → `submitted` (réponse déposée) →
 * `approved` ou `rejected`. Un rejet ramène la main au fournisseur, qui
 * redépose une réponse et repasse donc par `submitted`.
 */
export type DocumentAssignmentStatus =
  | 'sent'
  | 'submitted'
  | 'approved'
  | 'rejected';

export interface DocumentAssignment {
  id: number;
  document_id: number;
  user_id: number;
  status: DocumentAssignmentStatus;
  response_notes?: string | null;
  response_file_path?: string | null;
  rejection_reason?: string | null;
  responded_at?: string | null;
  document?: AdminDocument;
  user?: User;
  created_at?: string;
  updated_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Paramètres plateforme                                                      */
/* -------------------------------------------------------------------------- */

export interface Setting {
  id: number;
  key: string;
  value: string | null;
  type?: string | null;
  typed_value?: string | number | boolean | null;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Clés de réglages semées par SettingSeeder. */
export type SettingKey =
  | 'payment_gateway_active'
  | 'payment_orange_merchant_number'
  | 'payment_manual_instructions'
  | 'client_lifetime_access_fee'
  | 'currency'
  | 'platform_name'
  | 'support_phone'
  | 'support_whatsapp'
  | 'support_email';

/* -------------------------------------------------------------------------- */
/* Journal d'audit                                                            */
/* -------------------------------------------------------------------------- */

export interface AuditLog {
  id: number;
  user_id?: number | null;
  action: string;
  auditable_type?: string | null;
  auditable_id?: number | null;
  /** Phrase lisible enregistrée par `AuditLog::record()`. */
  description?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
  user?: User;
  created_at?: string;
}

/* -------------------------------------------------------------------------- */
/* Tableau de bord admin                                                      */
/* -------------------------------------------------------------------------- */

export interface AdminDashboardStats {
  users: {
    total: number;
    active: number;
    inactive: number;
    with_lifetime_access: number;
  };
  listings: {
    total: number;
    pending_validation: number;
    awaiting_payment: number;
    published: number;
    rejected: number;
    archived: number;
  };
  kyc: {
    pending: number;
    approved: number;
    rejected: number;
  };
  payments: {
    total_completed: number;
    total_pending: number;
    revenue_total: string | number;
    revenue_month: string | number;
    manual_payments: number;
  };
}

/* -------------------------------------------------------------------------- */
/* Demandes de location (UI anticipée — pas encore d'endpoint backend)        */
/* -------------------------------------------------------------------------- */

export type RentalRequestStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'completed';

/**
 * Demande de location avec ou sans chauffeur.
 * ⚠️ Aucune route backend ne l'expose encore (ni POST /v1/client/rentals/requests
 * ni GET /v1/client/rentals/my-requests). L'UI est construite en amont et
 * branchée sur un service qui échouera proprement jusqu'à livraison de l'API.
 */
export interface RentalRequest {
  id: number;
  user_id: number;
  listing_id: number;
  start_date: string;
  end_date: string;
  need_driver: boolean;
  notes?: string | null;
  status: RentalRequestStatus;
  listing?: Listing;
  created_at?: string;
  updated_at?: string;
}
