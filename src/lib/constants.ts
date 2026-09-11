/**
 * Libellés français et métadonnées d'affichage des énumérations métier.
 * Centralisé ici pour que badges, filtres et selects restent cohérents.
 */

import type { BadgeVariant } from '@/types/ui';
import type {
  AssignmentType,
  CategoryType,
  DriverAssignmentStatus,
  DriverStatus,
  DocumentAssignmentStatus,
  IdentityDocumentStatus,
  IdentityDocumentType,
  ListingStatus,
  OwnerType,
  PaymentStatus,
  PaymentType,
  PricePeriod,
  RentalRequestStatus,
  RoleSlug,
} from '@/types/models';

/** Ton visuel d'un état, utilisé par le composant StatusBadge. */
export type StatusTone =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'muted';

export interface StatusMeta {
  label: string;
  tone: StatusTone;
  /** Variante Shadcn de repli si le ton n'est pas géré. */
  variant?: BadgeVariant;
  description?: string;
}

/* -------------------------------------------------------------------------- */
/* Cycle de vie des annonces                                                  */
/* -------------------------------------------------------------------------- */

export const LISTING_STATUS_META: Record<ListingStatus, StatusMeta> = {
  draft: {
    label: 'Brouillon',
    tone: 'muted',
    description: "L'annonce n'est pas encore soumise à validation.",
  },
  pending_validation: {
    label: 'En attente de validation',
    tone: 'info',
    description: "Un administrateur BCEF examine l'annonce.",
  },
  awaiting_payment: {
    label: 'Paiement requis',
    tone: 'warning',
    description: 'Annonce validée : réglez les frais de publication pour la diffuser.',
  },
  published: {
    label: 'Publiée',
    tone: 'success',
    description: "L'annonce est visible dans le catalogue public.",
  },
  rejected: {
    label: 'Rejetée',
    tone: 'danger',
    description: 'Corrigez les points signalés puis soumettez à nouveau.',
  },
  archived: {
    label: 'Archivée',
    tone: 'muted',
    description: "L'annonce n'est plus diffusée.",
  },
};

/** Ordre d'affichage des statuts dans les filtres et onglets. */
export const LISTING_STATUS_ORDER: ListingStatus[] = [
  'pending_validation',
  'awaiting_payment',
  'published',
  'rejected',
  'draft',
  'archived',
];

/* -------------------------------------------------------------------------- */
/* Catégories & tarification                                                  */
/* -------------------------------------------------------------------------- */

export const CATEGORY_TYPE_LABEL: Record<CategoryType, string> = {
  product: 'Produit',
  service: 'Service',
  rental: 'Location',
};

/** Libellés orientés visiteur pour le filtre du catalogue. */
export const CATEGORY_TYPE_PUBLIC_LABEL: Record<CategoryType, string> = {
  product: 'Achat de biens',
  service: 'Prestations de service',
  rental: 'Location de véhicules',
};

export const PRICE_PERIOD_LABEL: Record<PricePeriod, string> = {
  fixed: 'Prix fixe',
  per_day: 'Par jour',
  per_trip: 'Par trajet',
  estimate: 'Sur devis',
};

export const OWNER_TYPE_LABEL: Record<OwnerType, string> = {
  bcef: 'Flotte BCEF',
  partner: 'Partenaire',
};

/* -------------------------------------------------------------------------- */
/* Paiements                                                                  */
/* -------------------------------------------------------------------------- */

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  provider_publication_fee: 'Frais de publication',
  client_lifetime_access: 'Accès à vie',
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, StatusMeta> = {
  pending: { label: 'En attente', tone: 'warning' },
  completed: { label: 'Confirmé', tone: 'success' },
  failed: { label: 'Échoué', tone: 'danger' },
  cancelled: { label: 'Annulé', tone: 'muted' },
};

/* -------------------------------------------------------------------------- */
/* KYC                                                                        */
/* -------------------------------------------------------------------------- */

export const IDENTITY_DOCUMENT_TYPE_LABEL: Record<IdentityDocumentType, string> = {
  cnib: 'CNIB',
  passport: 'Passeport',
};

export const IDENTITY_STATUS_META: Record<IdentityDocumentStatus, StatusMeta> = {
  pending: {
    label: 'En cours de vérification',
    tone: 'info',
    description: 'Votre pièce a été transmise et sera examinée sous peu.',
  },
  approved: {
    label: 'Vérifiée',
    tone: 'success',
    description: 'Votre identité est validée.',
  },
  rejected: {
    label: 'Rejetée',
    tone: 'danger',
    description: 'Transmettez une nouvelle pièce conforme.',
  },
};

/* -------------------------------------------------------------------------- */
/* Chauffeurs & affectations                                                  */
/* -------------------------------------------------------------------------- */

export const DRIVER_STATUS_META: Record<DriverStatus, StatusMeta> = {
  available: { label: 'Disponible', tone: 'success' },
  on_mission: { label: 'En mission', tone: 'info' },
  inactive: { label: 'Indisponible', tone: 'muted' },
};

export const ASSIGNMENT_TYPE_LABEL: Record<AssignmentType, string> = {
  rental_mission: 'Mission de location',
  company_hiring: 'Mise à disposition entreprise',
};

export const DRIVER_ASSIGNMENT_STATUS_META: Record<
  DriverAssignmentStatus,
  StatusMeta
> = {
  planned: { label: 'Planifiée', tone: 'info' },
  in_progress: { label: 'En cours', tone: 'warning' },
  completed: { label: 'Terminée', tone: 'success' },
  cancelled: { label: 'Annulée', tone: 'muted' },
};

/** Catégories de permis burkinabè, pour le formulaire chauffeur. */
export const LICENSE_TYPE_OPTIONS = [
  { value: 'A', label: 'A — Motocyclettes' },
  { value: 'B', label: 'B — Véhicules légers' },
  { value: 'C', label: 'C — Poids lourds' },
  { value: 'D', label: 'D — Transport de personnes' },
  { value: 'E', label: 'E — Remorques' },
  { value: 'F', label: 'F — Engins spéciaux' },
] as const;

/* -------------------------------------------------------------------------- */
/* Documents administratifs                                                   */
/* -------------------------------------------------------------------------- */

export const DOCUMENT_ASSIGNMENT_STATUS_META: Record<
  DocumentAssignmentStatus,
  StatusMeta
> = {
  pending: { label: 'À traiter', tone: 'warning' },
  submitted: { label: 'Réponse transmise', tone: 'info' },
  approved: { label: 'Approuvée', tone: 'success' },
  rejected: { label: 'Rejetée', tone: 'danger' },
};

/* -------------------------------------------------------------------------- */
/* Demandes de location (UI anticipée)                                        */
/* -------------------------------------------------------------------------- */

export const RENTAL_REQUEST_STATUS_META: Record<RentalRequestStatus, StatusMeta> = {
  pending: { label: 'En attente', tone: 'warning' },
  confirmed: { label: 'Confirmée', tone: 'success' },
  rejected: { label: 'Refusée', tone: 'danger' },
  cancelled: { label: 'Annulée', tone: 'muted' },
  completed: { label: 'Terminée', tone: 'info' },
};

/* -------------------------------------------------------------------------- */
/* Rôles                                                                      */
/* -------------------------------------------------------------------------- */

export const ROLE_LABEL: Record<RoleSlug, string> = {
  admin: 'Administrateur BCEF',
  vehicle_seller: 'Vendeur de véhicules',
  appliance_seller: "Vendeur d'électroménager",
  transporter: 'Transporteur',
  rental: 'Loueur de véhicules',
  client: 'Client',
};

/** Rôles proposés à la création d'un compte fournisseur par l'admin. */
export const PROVIDER_ROLE_OPTIONS: Array<{ value: RoleSlug; label: string }> = [
  { value: 'vehicle_seller', label: ROLE_LABEL.vehicle_seller },
  { value: 'appliance_seller', label: ROLE_LABEL.appliance_seller },
  { value: 'transporter', label: ROLE_LABEL.transporter },
  { value: 'rental', label: ROLE_LABEL.rental },
];

/* -------------------------------------------------------------------------- */
/* Géographie — villes et régions du Burkina Faso                             */
/* -------------------------------------------------------------------------- */

/**
 * Utilisé par le filtre « ville » du catalogue et les formulaires d'adresse.
 * ⚠️ Le backend n'expose pas encore de filtre géographique sur
 * GET /v1/client/listings : le filtre est construit en amont et appliqué
 * côté client en attendant.
 */
export const BURKINA_CITIES = [
  'Ouagadougou',
  'Bobo-Dioulasso',
  'Koudougou',
  'Ouahigouya',
  'Banfora',
  'Dédougou',
  'Kaya',
  'Tenkodogo',
  'Fada N’Gourma',
  'Gaoua',
  'Dori',
  'Ziniaré',
  'Réo',
  'Manga',
  'Nouna',
  'Garango',
  'Pouytenga',
  'Houndé',
  'Orodara',
  'Léo',
  'Yako',
  'Boulsa',
  'Djibo',
  'Diapaga',
  'Bogandé',
  'Solenzo',
  'Toma',
  'Zorgho',
  'Kongoussi',
  'Sapouy',
] as const;

export const CITY_OPTIONS = BURKINA_CITIES.map((city) => ({
  value: city,
  label: city,
}));

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                  */
/* -------------------------------------------------------------------------- */

export const PER_PAGE_OPTIONS = [12, 24, 48] as const;

export const DEFAULT_PER_PAGE = 12;

/** Tris disponibles côté catalogue (appliqués par l'UI). */
export const LISTING_SORT_OPTIONS = [
  { value: 'recent', label: 'Plus récentes' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'title_asc', label: 'Titre (A → Z)' },
] as const;

export type ListingSort = (typeof LISTING_SORT_OPTIONS)[number]['value'];

/** Bornes du filtre de prix (FCFA). */
export const PRICE_RANGE = { min: 0, max: 50_000_000, step: 250_000 } as const;

/* -------------------------------------------------------------------------- */
/* Uploads                                                                    */
/* -------------------------------------------------------------------------- */

export const LISTING_IMAGE_RULES = {
  maxFiles: 10,
  minFiles: 1,
  maxSizeBytes: 5 * 1024 * 1024,
  accept: 'image/jpeg,image/png,image/webp',
  mimes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
} as const;

export const KYC_FILE_RULES = {
  maxSizeBytes: 5 * 1024 * 1024,
  accept: 'image/jpeg,image/png,image/webp,application/pdf',
  mimes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'],
} as const;

/* -------------------------------------------------------------------------- */
/* Plateforme                                                                 */
/* -------------------------------------------------------------------------- */

export const PLATFORM = {
  name: 'BCEF',
  legalName: 'Seatle Expertise',
  tagline: 'La place de marché de la mobilité et de l’équipement au Burkina Faso',
  supportPhone: '+226 25 00 00 00',
  supportEmail: 'contact@bcef.bf',
  city: 'Ouagadougou, Burkina Faso',
} as const;
