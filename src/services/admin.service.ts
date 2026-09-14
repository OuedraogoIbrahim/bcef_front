/**
 * Back-office administrateur : modération, KYC, comptes, offres de location,
 * chauffeurs, paiements, catalogue et paramètres système.
 */

import apiClient from '@/lib/api-client';
import type { ApiMessage, ApiResource, Paginated } from '@/types/api';
import type {
  AdminDashboardStats,
  AdminDocument,
  AdminUser,
  AssignmentType,
  AuditLog,
  Category,
  CategoryType,
  Company,
  Driver,
  DriverAssignment,
  DriverAssignmentStatus,
  DriverStatus,
  IdentityDocument,
  IdentityDocumentStatus,
  Listing,
  ListingAttributes,
  ListingImage,
  ListingStatus,
  OwnerType,
  Payment,
  PaymentStatus,
  PaymentType,
  Permission,
  PricePeriod,
  PublicationRate,
  RentalPartner,
  Role,
  Setting,
  DocumentAssignment,
} from '@/types/models';

const SPACE = 'admin' as const;

/** Paramètres de pagination communs. */
interface PageParams {
  page?: number;
  per_page?: number;
}

/* ========================================================================== */
/* Tableau de bord                                                            */
/* ========================================================================== */

export const adminService = {
  async dashboard(): Promise<AdminDashboardStats> {
    // ⚠️ La route est `GET /v1/admin/dashboard` (et non `/dashboard/stats`).
    const { data } = await apiClient.get<ApiResource<AdminDashboardStats>>(
      '/admin/dashboard',
      { space: SPACE },
    );

    return data.data;
  },

  /* ======================================================================== */
  /* Annonces & modération                                                    */
  /* ======================================================================== */

  async listings(
    filters: PageParams & {
      status?: ListingStatus;
      category_id?: number;
      rental_partner_id?: number;
      user_id?: number;
      with_deleted?: boolean;
    } = {},
  ): Promise<Paginated<Listing>> {
    const { data } = await apiClient.get<Paginated<Listing>>('/admin/listings', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async listing(id: number | string): Promise<Listing> {
    const { data } = await apiClient.get<ApiResource<Listing>>(`/admin/listings/${id}`, {
      space: SPACE,
    });

    return data.data;
  },

  /**
   * Crée une annonce administrateur — c'est ainsi que sont publiées les offres
   * de location (flotte BCEF ou partenaire).
   *
   * ⚠️ Il n'existe pas de route `/v1/admin/rental-listings` : on utilise
   * `POST /v1/admin/listings` avec une catégorie de type `rental`. L'annonce est
   * publiée immédiatement (`status: published`), sans validation ni paiement.
   */
  async createListing(payload: {
    category_id: number;
    title: string;
    description: string;
    price: number;
    price_period: PricePeriod;
    owner_type?: OwnerType;
    rental_partner_id?: number | null;
    origin?: string | null;
    destination?: string | null;
    cargo_type?: string | null;
    attributes?: ListingAttributes;
  }): Promise<Listing> {
    const { data } = await apiClient.post<ApiResource<Listing>>(
      '/admin/listings',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateListing(
    id: number | string,
    payload: Partial<{
      title: string;
      description: string;
      price: number;
      price_period: PricePeriod;
      owner_type: OwnerType | null;
      rental_partner_id: number | null;
      origin: string | null;
      destination: string | null;
      cargo_type: string | null;
      attributes: ListingAttributes;
    }>,
  ): Promise<Listing> {
    const { data } = await apiClient.put<ApiResource<Listing>>(
      `/admin/listings/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async uploadListingImages(
    id: number | string,
    files: File[],
    primaryIndex = 0,
  ): Promise<ListingImage[]> {
    const form = new FormData();
    files.forEach((file) => form.append('images[]', file));
    form.append('primary_index', String(primaryIndex));

    const { data } = await apiClient.post<ApiResource<ListingImage[]>>(
      `/admin/listings/${id}/images`,
      form,
      { space: SPACE },
    );

    return data.data;
  },

  async deleteListingImage(
    listingId: number | string,
    imageId: number | string,
  ): Promise<void> {
    await apiClient.delete(`/admin/listings/${listingId}/images/${imageId}`, {
      space: SPACE,
    });
  },

  /**
   * Valide une annonce en attente → `awaiting_payment`, avec calcul des frais
   * de publication d'après le tarif du rôle du fournisseur.
   * ⚠️ Verbe PATCH, action `approve` (et non `POST .../validate`).
   */
  async approveListing(
    id: number | string,
  ): Promise<ApiMessage<{ status: ListingStatus; publication_fee: string | number }>> {
    const { data } = await apiClient.patch<
      ApiMessage<{ status: ListingStatus; publication_fee: string | number }>
    >(`/admin/listings/${id}/approve`, undefined, { space: SPACE });

    return data;
  },

  /** Rejette une annonce. Le motif est obligatoire (10 caractères minimum). */
  async rejectListing(
    id: number | string,
    rejectionReason: string,
  ): Promise<ApiMessage<Listing>> {
    const { data } = await apiClient.patch<ApiMessage<Listing>>(
      `/admin/listings/${id}/reject`,
      { rejection_reason: rejectionReason },
      { space: SPACE },
    );

    return data;
  },

  async archiveListing(id: number | string): Promise<ApiMessage> {
    const { data } = await apiClient.patch<ApiMessage>(
      `/admin/listings/${id}/archive`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async deleteListing(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/listings/${id}`, { space: SPACE });
  },

  /* ======================================================================== */
  /* Vérifications d'identité (KYC)                                           */
  /* ======================================================================== */

  async kycDocuments(
    filters: PageParams & { status?: IdentityDocumentStatus } = {},
  ): Promise<Paginated<IdentityDocument>> {
    const { data } = await apiClient.get<Paginated<IdentityDocument>>('/admin/kyc', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async kycDocument(id: number | string): Promise<IdentityDocument> {
    const { data } = await apiClient.get<ApiResource<IdentityDocument>>(
      `/admin/kyc/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  /** Approuve la pièce → `is_identity_verified = true` sur l'utilisateur. */
  async approveKyc(id: number | string): Promise<ApiMessage> {
    const { data } = await apiClient.patch<ApiMessage>(
      `/admin/kyc/${id}/approve`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async rejectKyc(id: number | string, rejectionReason: string): Promise<ApiMessage> {
    const { data } = await apiClient.patch<ApiMessage>(
      `/admin/kyc/${id}/reject`,
      { rejection_reason: rejectionReason },
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Comptes utilisateurs                                                     */
  /* ======================================================================== */

  async users(
    filters: PageParams & { role?: string; roles?: string[]; is_active?: boolean; search?: string } = {},
  ): Promise<Paginated<AdminUser>> {
    const { data } = await apiClient.get<Paginated<AdminUser>>('/admin/users', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async user(id: number | string): Promise<AdminUser> {
    const { data } = await apiClient.get<ApiResource<AdminUser>>(`/admin/users/${id}`, {
      space: SPACE,
    });

    return data.data;
  },

  /** Crée un compte fournisseur (ou client) et lui affecte son rôle. */
  async createUser(payload: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    password: string;
    role_id: number;
  }): Promise<AdminUser> {
    const { data } = await apiClient.post<ApiResource<AdminUser>>('/admin/users', payload, {
      space: SPACE,
    });

    return data.data;
  },

  async updateUser(
    id: number | string,
    payload: Partial<{
      first_name: string;
      last_name: string;
      email: string;
      phone: string;
      password: string;
    }>,
  ): Promise<AdminUser> {
    const { data } = await apiClient.put<ApiResource<AdminUser>>(
      `/admin/users/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async toggleUserActive(
    id: number | string,
  ): Promise<ApiMessage<{ is_active: boolean }>> {
    const { data } = await apiClient.patch<ApiMessage<{ is_active: boolean }>>(
      `/admin/users/${id}/toggle-active`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async assignUserRole(id: number | string, roleId: number): Promise<ApiMessage<AdminUser>> {
    const { data } = await apiClient.post<ApiMessage<AdminUser>>(
      `/admin/users/${id}/roles`,
      { role_id: roleId },
      { space: SPACE },
    );

    return data;
  },

  async deleteUser(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/users/${id}`, { space: SPACE });
  },

  /* --- Entreprise rattachée à un fournisseur ----------------------------- */

  async userCompany(userId: number | string): Promise<Company | null> {
    const { data } = await apiClient.get<ApiResource<Company | null>>(
      `/admin/users/${userId}/company`,
      { space: SPACE },
    );

    return data.data;
  },

  async createUserCompany(
    userId: number | string,
    payload: Partial<Company> & { company_name: string; contact_1: string },
  ): Promise<Company> {
    const { data } = await apiClient.post<ApiResource<Company>>(
      `/admin/users/${userId}/company`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateUserCompany(
    userId: number | string,
    payload: Partial<Company>,
  ): Promise<Company> {
    const { data } = await apiClient.put<ApiResource<Company>>(
      `/admin/users/${userId}/company`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async uploadUserCompanyLogo(userId: number | string, file: File): Promise<ApiMessage> {
    const form = new FormData();
    form.append('logo', file);

    const { data } = await apiClient.post<ApiMessage>(
      `/admin/users/${userId}/company/logo`,
      form,
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Catégories                                                               */
  /* ======================================================================== */

  async categories(
    filters: PageParams & { type?: CategoryType; is_active?: boolean } = {},
  ): Promise<Category[]> {
    const { data } = await apiClient.get<ApiResource<Category[]> | Paginated<Category>>(
      '/admin/categories',
      { params: filters, space: SPACE },
    );

    return data.data;
  },

  async category(id: number | string): Promise<Category> {
    const { data } = await apiClient.get<ApiResource<Category>>(
      `/admin/categories/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  async createCategory(payload: {
    name: string;
    description?: string | null;
    type: CategoryType;
  }): Promise<Category> {
    const { data } = await apiClient.post<ApiResource<Category>>(
      '/admin/categories',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateCategory(
    id: number | string,
    payload: Partial<{ name: string; description: string | null; type: CategoryType }>,
  ): Promise<Category> {
    const { data } = await apiClient.put<ApiResource<Category>>(
      `/admin/categories/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async toggleCategoryActive(
    id: number | string,
  ): Promise<ApiMessage<{ is_active: boolean }>> {
    const { data } = await apiClient.patch<ApiMessage<{ is_active: boolean }>>(
      `/admin/categories/${id}/toggle-active`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async deleteCategory(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/categories/${id}`, { space: SPACE });
  },

  /* ======================================================================== */
  /* Grille tarifaire des publications                                        */
  /* ======================================================================== */

  async publicationRates(): Promise<PublicationRate[]> {
    const { data } = await apiClient.get<
      ApiResource<PublicationRate[]> | Paginated<PublicationRate>
    >('/admin/publication-rates', { space: SPACE });

    return data.data;
  },

  async updatePublicationRate(
    id: number | string,
    payload: { amount: number },
  ): Promise<PublicationRate> {
    const { data } = await apiClient.put<ApiResource<PublicationRate>>(
      `/admin/publication-rates/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  /* ======================================================================== */
  /* Partenaires locateurs                                                    */
  /* ======================================================================== */

  async rentalPartners(filters: PageParams = {}): Promise<RentalPartner[]> {
    const { data } = await apiClient.get<
      ApiResource<RentalPartner[]> | Paginated<RentalPartner>
    >('/admin/rental-partners', { params: filters, space: SPACE });

    return data.data;
  },

  async rentalPartner(id: number | string): Promise<RentalPartner> {
    const { data } = await apiClient.get<ApiResource<RentalPartner>>(
      `/admin/rental-partners/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  async createRentalPartner(payload: Partial<RentalPartner> & { name: string }): Promise<
    RentalPartner
  > {
    const { data } = await apiClient.post<ApiResource<RentalPartner>>(
      '/admin/rental-partners',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateRentalPartner(
    id: number | string,
    payload: Partial<RentalPartner>,
  ): Promise<RentalPartner> {
    const { data } = await apiClient.put<ApiResource<RentalPartner>>(
      `/admin/rental-partners/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async toggleRentalPartnerActive(
    id: number | string,
  ): Promise<ApiMessage<{ is_active: boolean }>> {
    const { data } = await apiClient.patch<ApiMessage<{ is_active: boolean }>>(
      `/admin/rental-partners/${id}/toggle-active`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async deleteRentalPartner(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/rental-partners/${id}`, { space: SPACE });
  },

  /* ======================================================================== */
  /* Chauffeurs                                                               */
  /* ======================================================================== */

  async drivers(
    filters: PageParams & { status?: DriverStatus; license_type?: string; search?: string; only_deleted?: boolean } = {},
  ): Promise<Paginated<Driver>> {
    const { data } = await apiClient.get<Paginated<Driver>>('/admin/drivers', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async driver(id: number | string): Promise<Driver> {
    const { data } = await apiClient.get<ApiResource<Driver>>(`/admin/drivers/${id}`, {
      space: SPACE,
    });

    return data.data;
  },

  async createDriver(payload: {
    first_name: string;
    last_name: string;
    phone: string;
    license_types: string[];
    experience_years?: number | null;
    internal_notes?: string | null;
  }): Promise<Driver> {
    const { data } = await apiClient.post<ApiResource<Driver>>('/admin/drivers', payload, {
      space: SPACE,
    });

    return data.data;
  },

  async updateDriver(
    id: number | string,
    payload: Partial<{
      first_name: string;
      last_name: string;
      phone: string;
      license_types: string[];
      experience_years: number | null;
      internal_notes: string | null;
    }>,
  ): Promise<Driver> {
    const { data } = await apiClient.put<ApiResource<Driver>>(
      `/admin/drivers/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateDriverStatus(
    id: number | string,
    status: DriverStatus,
  ): Promise<ApiMessage<Driver>> {
    const { data } = await apiClient.patch<ApiMessage<Driver>>(
      `/admin/drivers/${id}/status`,
      { status },
      { space: SPACE },
    );

    return data;
  },

  async deleteDriver(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/drivers/${id}`, { space: SPACE });
  },

  async restoreDriver(id: number | string): Promise<Driver> {
    const { data } = await apiClient.post<ApiResource<Driver>>(
      `/admin/drivers/${id}/restore`,
      {},
      { space: SPACE },
    );

    return data.data;
  },

  /* ======================================================================== */
  /* Affectations de chauffeurs                                               */
  /* ======================================================================== */

  async driverAssignments(
    filters: PageParams & {
      driver_id?: number;
      client_id?: number;
      status?: DriverAssignmentStatus;
    } = {},
  ): Promise<Paginated<DriverAssignment>> {
    const { data } = await apiClient.get<Paginated<DriverAssignment>>(
      '/admin/driver-assignments',
      { params: filters, space: SPACE },
    );

    return data;
  },

  async driverAssignment(id: number | string): Promise<DriverAssignment> {
    const { data } = await apiClient.get<ApiResource<DriverAssignment>>(
      `/admin/driver-assignments/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  async createDriverAssignment(payload: {
    driver_id: number;
    client_id: number;
    listing_id?: number | null;
    assignment_type: AssignmentType;
    start_date: string;
    end_date?: string | null;
    internal_notes?: string | null;
  }): Promise<DriverAssignment> {
    const { data } = await apiClient.post<ApiResource<DriverAssignment>>(
      '/admin/driver-assignments',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateDriverAssignment(
    id: number | string,
    payload: Partial<{
      driver_id: number;
      client_id: number;
      listing_id: number | null;
      assignment_type: AssignmentType;
      start_date: string;
      end_date: string | null;
      internal_notes: string | null;
    }>,
  ): Promise<DriverAssignment> {
    const { data } = await apiClient.put<ApiResource<DriverAssignment>>(
      `/admin/driver-assignments/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateDriverAssignmentStatus(
    id: number | string,
    status: DriverAssignmentStatus,
  ): Promise<ApiMessage<DriverAssignment>> {
    const { data } = await apiClient.patch<ApiMessage<DriverAssignment>>(
      `/admin/driver-assignments/${id}/status`,
      { status },
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Paiements                                                                */
  /* ======================================================================== */

  async payments(
    filters: PageParams & {
      type?: PaymentType;
      status?: PaymentStatus;
      user_id?: number;
      date_from?: string;
      date_to?: string;
    } = {},
  ): Promise<Paginated<Payment>> {
    const { data } = await apiClient.get<Paginated<Payment>>('/admin/payments', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async payment(id: number | string): Promise<Payment> {
    const { data } = await apiClient.get<ApiResource<Payment>>(`/admin/payments/${id}`, {
      space: SPACE,
    });

    return data.data;
  },

  /** Enregistre un paiement encaissé hors plateforme (Orange Money manuel). */
  async recordPayment(payload: {
    user_id: number;
    listing_id?: number | null;
    type: PaymentType;
    amount: number;
    payment_method?: string;
    transaction_reference?: string;
    admin_notes?: string;
  }): Promise<Payment> {
    const { data } = await apiClient.post<ApiResource<Payment>>(
      '/admin/payments',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async uploadPaymentProof(id: number | string, file: File): Promise<ApiMessage> {
    const form = new FormData();
    form.append('proof', file);

    const { data } = await apiClient.post<ApiMessage>(
      `/admin/payments/${id}/proof`,
      form,
      { space: SPACE },
    );

    return data;
  },

  /**
   * Confirme un paiement manuel : active le client (accès à vie) ou publie
   * l'annonce dont les frais viennent d'être réglés.
   */
  async confirmPayment(id: number | string): Promise<ApiMessage<Payment>> {
    const { data } = await apiClient.patch<ApiMessage<Payment>>(
      `/admin/payments/${id}/confirm`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  /**
   * Annule un paiement en attente.
   */
  async cancelPayment(
    id: number | string,
    reason?: string,
  ): Promise<ApiMessage<Payment>> {
    const { data } = await apiClient.patch<ApiMessage<Payment>>(
      `/admin/payments/${id}/cancel`,
      reason ? { reason } : undefined,
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Documents administratifs                                                 */
  /* ======================================================================== */

  async documents(filters: PageParams = {}): Promise<Paginated<AdminDocument>> {
    const { data } = await apiClient.get<Paginated<AdminDocument>>('/admin/documents', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async document(id: number | string): Promise<AdminDocument> {
    const { data } = await apiClient.get<ApiResource<AdminDocument>>(
      `/admin/documents/${id}`,
      { space: SPACE },
    );

    return data.data;
  },

  async createDocument(payload: {
    title: string;
    description?: string | null;
    requires_response?: boolean;
  }): Promise<AdminDocument> {
    const { data } = await apiClient.post<ApiResource<AdminDocument>>(
      '/admin/documents',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updateDocument(
    id: number | string,
    payload: Partial<{
      title: string;
      description: string | null;
      requires_response: boolean;
    }>,
  ): Promise<AdminDocument> {
    const { data } = await apiClient.put<ApiResource<AdminDocument>>(
      `/admin/documents/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async uploadDocumentFile(id: number | string, file: File): Promise<ApiMessage> {
    const form = new FormData();
    form.append('file', file);

    const { data } = await apiClient.post<ApiMessage>(
      `/admin/documents/${id}/file`,
      form,
      { space: SPACE },
    );

    return data;
  },

  async deleteDocument(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/documents/${id}`, { space: SPACE });
  },

  /** Assigne un document à un ou plusieurs fournisseurs. */
  async assignDocument(
    id: number | string,
    userIds: number[],
  ): Promise<ApiMessage<DocumentAssignment[]>> {
    const { data } = await apiClient.post<ApiMessage<DocumentAssignment[]>>(
      `/admin/documents/${id}/assign`,
      { user_ids: userIds },
      { space: SPACE },
    );

    return data;
  },

  async documentAssignments(id: number | string): Promise<DocumentAssignment[]> {
    const { data } = await apiClient.get<
      ApiResource<DocumentAssignment[]> | Paginated<DocumentAssignment>
    >(`/admin/documents/${id}/assignments`, { space: SPACE });

    return data.data;
  },

  async approveAssignment(id: number | string): Promise<ApiMessage> {
    const { data } = await apiClient.patch<ApiMessage>(
      `/admin/assignments/${id}/approve`,
      undefined,
      { space: SPACE },
    );

    return data;
  },

  async rejectAssignment(
    id: number | string,
    rejectionReason: string,
  ): Promise<ApiMessage> {
    const { data } = await apiClient.patch<ApiMessage>(
      `/admin/assignments/${id}/reject`,
      { rejection_reason: rejectionReason },
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Rôles & permissions                                                      */
  /* ======================================================================== */

  async roles(): Promise<Role[]> {
    const { data } = await apiClient.get<ApiResource<Role[]> | Paginated<Role>>(
      '/admin/roles',
      { space: SPACE },
    );

    return data.data;
  },

  async role(id: number | string): Promise<Role> {
    const { data } = await apiClient.get<ApiResource<Role>>(`/admin/roles/${id}`, {
      space: SPACE,
    });

    return data.data;
  },

  async createRole(payload: {
    name: string;
    slug?: string;
    description?: string | null;
  }): Promise<Role> {
    const { data } = await apiClient.post<ApiResource<Role>>('/admin/roles', payload, {
      space: SPACE,
    });

    return data.data;
  },

  async updateRole(
    id: number | string,
    payload: Partial<{ name: string; slug: string; description: string | null }>,
  ): Promise<Role> {
    const { data } = await apiClient.put<ApiResource<Role>>(`/admin/roles/${id}`, payload, {
      space: SPACE,
    });

    return data.data;
  },

  async deleteRole(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/roles/${id}`, { space: SPACE });
  },

  async syncRolePermissions(
    id: number | string,
    permissionIds: number[],
  ): Promise<ApiMessage<Role>> {
    const { data } = await apiClient.post<ApiMessage<Role>>(
      `/admin/roles/${id}/permissions`,
      { permission_ids: permissionIds },
      { space: SPACE },
    );

    return data;
  },

  async permissions(): Promise<Permission[]> {
    const { data } = await apiClient.get<
      ApiResource<Permission[]> | Paginated<Permission>
    >('/admin/permissions', { space: SPACE });

    return data.data;
  },

  async createPermission(payload: {
    name: string;
    slug?: string;
    description?: string | null;
  }): Promise<Permission> {
    const { data } = await apiClient.post<ApiResource<Permission>>(
      '/admin/permissions',
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async updatePermission(
    id: number | string,
    payload: Partial<{ name: string; slug: string; description: string | null }>,
  ): Promise<Permission> {
    const { data } = await apiClient.put<ApiResource<Permission>>(
      `/admin/permissions/${id}`,
      payload,
      { space: SPACE },
    );

    return data.data;
  },

  async deletePermission(id: number | string): Promise<void> {
    await apiClient.delete(`/admin/permissions/${id}`, { space: SPACE });
  },

  /* ======================================================================== */
  /* Paramètres système                                                       */
  /* ======================================================================== */

  async settings(): Promise<Setting[]> {
    const { data } = await apiClient.get<ApiResource<Setting[]> | Setting[]>(
      '/admin/settings',
      { space: SPACE },
    );

    return Array.isArray(data) ? data : data.data;
  },

  /** Met à jour un réglage par sa clé (`PUT /v1/admin/settings/{key}`). */
  async updateSetting(
    key: string,
    value: string | number | boolean,
  ): Promise<ApiMessage<Setting>> {
    const { data } = await apiClient.put<ApiMessage<Setting>>(
      `/admin/settings/${key}`,
      { value: typeof value === 'boolean' ? String(value) : value },
      { space: SPACE },
    );

    return data;
  },

  /** Uploader le logo officiel de la plateforme (`POST /v1/admin/settings/logo`). */
  async uploadLogo(file: File): Promise<{ message: string; data: Setting; logo_url: string }> {
    const formData = new FormData();
    formData.append('logo', file);

    const { data } = await apiClient.post<{
      message: string;
      data: Setting;
      logo_url: string;
    }>('/admin/settings/logo', formData, { space: SPACE });

    return data;
  },

  /** Supprimer le logo officiel de la plateforme (`DELETE /v1/admin/settings/logo`). */
  async deleteLogo(): Promise<ApiMessage<Setting>> {
    const { data } = await apiClient.delete<ApiMessage<Setting>>(
      '/admin/settings/logo',
      { space: SPACE },
    );

    return data;
  },

  /* ======================================================================== */
  /* Journal d'audit                                                          */
  /* ======================================================================== */

  async auditLogs(
    filters: PageParams & {
      action?: string;
      user_id?: number;
      date_from?: string;
      date_to?: string;
    } = {},
  ): Promise<Paginated<AuditLog>> {
    const { data } = await apiClient.get<Paginated<AuditLog>>('/admin/audit-logs', {
      params: filters,
      space: SPACE,
    });

    return data;
  },

  async auditLog(id: number | string): Promise<AuditLog> {
    const { data } = await apiClient.get<ApiResource<AuditLog>>(
      `/admin/audit-logs/${id}`,
      { space: SPACE },
    );

    return data.data;
  },
};

export default adminService;
