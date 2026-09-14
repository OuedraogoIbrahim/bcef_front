/**
 * Table de routage de l'application.
 *
 * Toute l'application est fermée : les pages communes (accueil, catalogue,
 * pages d'information) passent par `RequireAuth`, les trois espaces métier par
 * `ProtectedRoute`, et les écrans de connexion par `GuestRoute`. Seuls
 * l'inscription, les trois logins et l'écran de compte désactivé s'affichent
 * sans session.
 * Toutes les pages sont chargées à la demande — le back-office ne pèse rien
 * dans le bundle d'un simple consultant du catalogue.
 */

import { lazy, Suspense } from 'react';
import type { ComponentType, ReactElement } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

import { AuthLayout } from '@/layouts/AuthLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ClientLayout } from '@/layouts/ClientLayout';
import { ProviderLayout } from '@/layouts/ProviderLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { ProtectedRoute, GuestRoute, RequireAuth } from '@/routes/ProtectedRoute';
import { RouteError, RouteFallback } from '@/components/shared/route-fallback';
import { paths } from '@/routes/paths';

/** Enveloppe un composant paresseux dans son fallback de chargement. */
function lazyPage(loader: () => Promise<{ default: ComponentType }>): ReactElement {
  const Component = lazy(loader);

  return (
    <Suspense fallback={<RouteFallback />}>
      <Component />
    </Suspense>
  );
}

/** Enveloppe une page du back-office avec la vérification de permission requise. */
function adminPage(
  loader: () => Promise<{ default: ComponentType }>,
  permission?: string | string[],
): ReactElement {
  const page = lazyPage(loader);
  if (!permission) return page;

  return (
    <ProtectedRoute space="admin" permission={permission}>
      {page}
    </ProtectedRoute>
  );
}

/* -------------------------------------------------------------------------- */
/* Pages communes — accessibles à tout compte connecté, quel que soit l'espace */
/* -------------------------------------------------------------------------- */

const sharedRoutes = [
  { index: true, element: lazyPage(() => import('@/pages/public/HomePage')) },
  { path: paths.catalog, element: lazyPage(() => import('@/pages/public/CatalogPage')) },
  {
    path: `${paths.catalog}/:id`,
    element: lazyPage(() => import('@/pages/public/ListingDetailPage')),
  },
  { path: paths.rentals, element: lazyPage(() => import('@/pages/public/RentalsPage')) },
  {
    path: paths.transport,
    element: lazyPage(() => import('@/pages/public/TransportPage')),
  },
  { path: paths.drivers, element: lazyPage(() => import('@/pages/public/DriversPage')) },
  { path: paths.about, element: lazyPage(() => import('@/pages/public/AboutPage')) },
  {
    path: paths.becomeProvider,
    element: lazyPage(() => import('@/pages/public/BecomeProviderPage')),
  },
  {
    path: paths.forbidden,
    element: lazyPage(() => import('@/pages/ForbiddenPage')),
  },
  { path: '*', element: lazyPage(() => import('@/pages/NotFoundPage')) },
];

/* -------------------------------------------------------------------------- */
/* Client                                                                     */
/* -------------------------------------------------------------------------- */

const clientRoutes = [
  { index: true, element: lazyPage(() => import('@/pages/client/DashboardPage')) },
  {
    path: paths.clientActivate,
    element: lazyPage(() => import('@/pages/client/ActivateAccessPage')),
  },
  {
    path: paths.clientPayments,
    element: lazyPage(() => import('@/pages/client/PaymentsPage')),
  },
  {
    path: paths.clientRentalRequests,
    element: lazyPage(() => import('@/pages/client/RentalRequestsPage')),
  },
  {
    path: paths.clientProfile,
    element: lazyPage(() => import('@/pages/client/ProfilePage')),
  },
];

/* -------------------------------------------------------------------------- */
/* Fournisseur                                                                */
/* -------------------------------------------------------------------------- */

const providerRoutes = [
  { index: true, element: lazyPage(() => import('@/pages/provider/DashboardPage')) },
  {
    path: paths.providerListings,
    element: lazyPage(() => import('@/pages/provider/ListingsPage')),
  },
  {
    path: paths.providerListingNew,
    element: lazyPage(() => import('@/pages/provider/ListingFormPage')),
  },
  {
    path: `${paths.providerListings}/:id`,
    element: lazyPage(() => import('@/pages/provider/ListingDetailPage')),
  },
  {
    path: `${paths.providerListings}/:id/modifier`,
    element: lazyPage(() => import('@/pages/provider/ListingFormPage')),
  },
  {
    path: paths.providerCompany,
    element: lazyPage(() => import('@/pages/provider/CompanyPage')),
  },
  {
    path: paths.providerKyc,
    element: lazyPage(() => import('@/pages/provider/KycPage')),
  },
  {
    path: paths.providerDocuments,
    element: lazyPage(() => import('@/pages/provider/DocumentsPage')),
  },
  {
    path: paths.providerPayments,
    element: lazyPage(() => import('@/pages/provider/PaymentsPage')),
  },
  {
    path: paths.providerProfile,
    element: lazyPage(() => import('@/pages/provider/ProfilePage')),
  },
];

/* -------------------------------------------------------------------------- */
/* Administration                                                             */
/* -------------------------------------------------------------------------- */

const adminRoutes = [
  { index: true, element: adminPage(() => import('@/pages/admin/DashboardPage')) },
  {
    path: paths.adminModeration,
    element: adminPage(() => import('@/pages/admin/ModerationPage'), 'validate_listings'),
  },
  {
    path: paths.adminKyc,
    element: adminPage(() => import('@/pages/admin/KycPage'), 'verify_identity'),
  },
  {
    path: paths.adminListings,
    element: adminPage(() => import('@/pages/admin/ListingsPage'), 'validate_listings'),
  },
  {
    path: paths.adminListingNew,
    element: adminPage(() => import('@/pages/admin/ListingFormPage'), 'validate_listings'),
  },
  {
    path: `${paths.adminListings}/:id`,
    element: adminPage(() => import('@/pages/admin/ListingDetailPage'), 'validate_listings'),
  },
  {
    // Même formulaire que la création : la présence de `:id` bascule en édition.
    path: `${paths.adminListings}/:id/modifier`,
    element: adminPage(() => import('@/pages/admin/ListingFormPage'), 'validate_listings'),
  },
  {
    path: paths.adminRentals,
    element: adminPage(() => import('@/pages/admin/RentalsPage'), 'publish_rental'),
  },
  {
    path: paths.adminRentalPartners,
    element: adminPage(() => import('@/pages/admin/RentalPartnersPage'), 'manage_rental_partners'),
  },
  {
    path: paths.adminCategories,
    element: adminPage(() => import('@/pages/admin/CategoriesPage'), 'manage_categories'),
  },
  {
    path: paths.adminDrivers,
    element: adminPage(() => import('@/pages/admin/DriversPage'), 'manage_drivers'),
  },
  {
    path: paths.adminAssignments,
    element: adminPage(() => import('@/pages/admin/AssignmentsPage'), 'assign_drivers'),
  },
  {
    path: paths.adminDocuments,
    element: adminPage(() => import('@/pages/admin/DocumentsPage'), 'send_documents'),
  },
  {
    path: paths.adminUsers,
    element: adminPage(() => import('@/pages/admin/UsersPage'), 'manage_users'),
  },
  {
    path: paths.adminUserNew,
    element: adminPage(() => import('@/pages/admin/UserFormPage'), 'manage_users'),
  },
  {
    path: `${paths.adminUsers}/:id`,
    element: adminPage(() => import('@/pages/admin/UserDetailPage'), 'manage_users'),
  },
  {
    path: paths.adminPayments,
    element: adminPage(() => import('@/pages/admin/PaymentsPage'), 'manage_payments'),
  },
  {
    path: paths.adminRates,
    element: adminPage(() => import('@/pages/admin/RatesPage'), 'manage_publication_rates'),
  },
  {
    path: paths.adminRoles,
    element: adminPage(() => import('@/pages/admin/RolesPage'), 'manage_roles'),
  },
  {
    path: paths.adminSettings,
    element: adminPage(() => import('@/pages/admin/SettingsPage'), 'manage_settings'),
  },
  {
    path: paths.adminAuditLogs,
    element: adminPage(() => import('@/pages/admin/AuditLogsPage'), 'view_audit_logs'),
  },
];

/* -------------------------------------------------------------------------- */
/* Assemblage                                                                 */
/* -------------------------------------------------------------------------- */

export const router = createBrowserRouter([
  /* Connexion & inscription — hors layout public pour occuper tout l'écran. */
  {
    element: <GuestRoute space="client" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout space="client" />,
        children: [
          { path: paths.login, element: lazyPage(() => import('@/pages/auth/ClientLoginPage')) },
          {
            path: paths.register,
            element: lazyPage(() => import('@/pages/auth/RegisterPage')),
          },
        ],
      },
    ],
  },
  {
    element: <GuestRoute space="provider" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout space="provider" />,
        children: [
          {
            path: paths.providerLogin,
            element: lazyPage(() => import('@/pages/auth/ProviderLoginPage')),
          },
        ],
      },
    ],
  },
  {
    element: <GuestRoute space="admin" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout space="admin" />,
        children: [
          {
            path: paths.adminLogin,
            element: lazyPage(() => import('@/pages/auth/AdminLoginPage')),
          },
        ],
      },
    ],
  },

  /* Espace client */
  {
    path: paths.clientHome,
    element: <ProtectedRoute space="client" />,
    errorElement: <RouteError />,
    children: [{ element: <ClientLayout />, children: clientRoutes }],
  },

  /* Espace fournisseur */
  {
    path: paths.providerHome,
    element: <ProtectedRoute space="provider" />,
    errorElement: <RouteError />,
    children: [{ element: <ProviderLayout />, children: providerRoutes }],
  },

  /* Back-office */
  {
    path: paths.adminHome,
    element: <ProtectedRoute space="admin" />,
    errorElement: <RouteError />,
    children: [{ element: <AdminLayout />, children: adminRoutes }],
  },

  /* Compte désactivé — hors de toute garde, sinon la redirection boucle. */
  {
    path: paths.accountDeactivated,
    element: lazyPage(() => import('@/pages/AccountDeactivatedPage')),
    errorElement: <RouteError />,
  },

  /* Anciennes adresses conservées par courtoisie. */
  { path: '/catalogue', element: <Navigate to={paths.catalog} replace /> },

  /* Pages communes — en dernier pour que leur `*` ne capte pas les autres. */
  {
    path: paths.home,
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [{ element: <PublicLayout />, children: sharedRoutes }],
  },
]);

export default router;
