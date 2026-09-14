/**
 * Chemins de l'application, centralisés pour éviter les chaînes en dur
 * dans les liens et les redirections.
 */

export const paths = {
  /* Espace public */
  home: '/',
  catalog: '/annonces',
  listing: (id: number | string) => `/annonces/${id}`,
  rentals: '/locations',
  drivers: '/chauffeurs',
  transport: '/transport',
  about: '/a-propos',
  becomeProvider: '/devenir-fournisseur',

  /* Espace client */
  login: '/connexion',
  register: '/inscription',
  clientHome: '/mon-compte',
  clientActivate: '/mon-compte/activation',
  clientPayments: '/mon-compte/paiements',
  clientRentalRequests: '/mon-compte/demandes-location',
  clientProfile: '/mon-compte/profil',

  /* Espace fournisseur */
  providerLogin: '/fournisseur/connexion',
  providerHome: '/fournisseur',
  providerListings: '/fournisseur/annonces',
  providerListingNew: '/fournisseur/annonces/nouvelle',
  providerListing: (id: number | string) => `/fournisseur/annonces/${id}`,
  providerListingEdit: (id: number | string) => `/fournisseur/annonces/${id}/modifier`,
  providerKyc: '/fournisseur/verification',
  providerCompany: '/fournisseur/entreprise',
  providerPayments: '/fournisseur/paiements',
  providerDocuments: '/fournisseur/documents',
  providerProfile: '/fournisseur/profil',

  /* Back-office administrateur */
  adminLogin: '/admin/connexion',
  adminHome: '/admin',
  adminListings: '/admin/annonces',
  adminListing: (id: number | string) => `/admin/annonces/${id}`,
  adminListingNew: '/admin/annonces/nouvelle',
  adminListingEdit: (id: number | string) => `/admin/annonces/${id}/modifier`,
  adminModeration: '/admin/moderation',
  adminKyc: '/admin/verifications',
  adminUsers: '/admin/utilisateurs',
  adminUser: (id: number | string) => `/admin/utilisateurs/${id}`,
  adminUserNew: '/admin/utilisateurs/nouveau',
  adminRentals: '/admin/locations',
  adminRentalPartners: '/admin/partenaires',
  adminDrivers: '/admin/chauffeurs',
  adminAssignments: '/admin/affectations',
  adminPayments: '/admin/paiements',
  adminCategories: '/admin/categories',
  adminRates: '/admin/tarifs',
  adminDocuments: '/admin/documents',
  adminRoles: '/admin/roles',
  adminSettings: '/admin/parametres',
  adminAuditLogs: '/admin/journal',

  /* Divers */
  forbidden: '/acces-refuse',
  /** Écran affiché quand l'API refuse les données pour cause de compte désactivé. */
  accountDeactivated: '/compte-desactive',
} as const;

export default paths;
