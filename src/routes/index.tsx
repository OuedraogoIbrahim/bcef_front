/**
 * Table de routage de l'application.
 *
 * Chaque espace est une branche : public (libre), client, fournisseur et admin
 * sont protégés par `ProtectedRoute`, les écrans de connexion par `GuestRoute`.
 * Toutes les pages sont chargées à la demande — le back-office ne pèse rien
 * dans le bundle d'un visiteur du catalogue.
 */

import { lazy, Suspense } from 'react';
import type { ComponentType, ReactElement } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

import { AuthLayout } from '@/layouts/AuthLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ClientLayout } from '@/layouts/ClientLayout';
import { ProviderLayout } from '@/layouts/ProviderLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { ProtectedRoute, GuestRoute } from '@/routes/ProtectedRoute';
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

/* -------------------------------------------------------------------------- */
/* Public                                                                     */
/* -------------------------------------------------------------------------- */

const publicRoutes = [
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
  { path: paths.contact, element: lazyPage(() => import('@/pages/public/ContactPage')) },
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
    path: paths.clientNewRentalRequest,
    element: lazyPage(() => import('@/pages/client/NewRentalRequestPage')),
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
  { index: true, element: lazyPage(() => import('@/pages/admin/DashboardPage')) },
  {
    path: paths.adminModeration,
    element: lazyPage(() => import('@/pages/admin/ModerationPage')),
  },
  {
    path: paths.adminKyc,
    element: lazyPage(() => import('@/pages/admin/KycPage')),
  },
  {
    path: paths.adminListings,
    element: lazyPage(() => import('@/pages/admin/ListingsPage')),
  },
  {
    path: paths.adminListingNew,
    element: lazyPage(() => import('@/pages/admin/ListingFormPage')),
  },
  {
    path: `${paths.adminListings}/:id`,
    element: lazyPage(() => import('@/pages/admin/ListingDetailPage')),
  },
  {
    // Même formulaire que la création : la présence de `:id` bascule en édition.
    path: `${paths.adminListings}/:id/modifier`,
    element: lazyPage(() => import('@/pages/admin/ListingFormPage')),
  },
  {
    path: paths.adminRentals,
    element: lazyPage(() => import('@/pages/admin/RentalsPage')),
  },
  {
    path: paths.adminRentalPartners,
    element: lazyPage(() => import('@/pages/admin/RentalPartnersPage')),
  },
  {
    path: paths.adminCategories,
    element: lazyPage(() => import('@/pages/admin/CategoriesPage')),
  },
  {
    path: paths.adminDrivers,
    element: lazyPage(() => import('@/pages/admin/DriversPage')),
  },
  {
    path: paths.adminAssignments,
    element: lazyPage(() => import('@/pages/admin/AssignmentsPage')),
  },
  {
    path: paths.adminDocuments,
    element: lazyPage(() => import('@/pages/admin/DocumentsPage')),
  },
  {
    path: paths.adminUsers,
    element: lazyPage(() => import('@/pages/admin/UsersPage')),
  },
  {
    path: paths.adminUserNew,
    element: lazyPage(() => import('@/pages/admin/UserFormPage')),
  },
  {
    path: `${paths.adminUsers}/:id`,
    element: lazyPage(() => import('@/pages/admin/UserDetailPage')),
  },
  {
    path: paths.adminPayments,
    element: lazyPage(() => import('@/pages/admin/PaymentsPage')),
  },
  {
    path: paths.adminRates,
    element: lazyPage(() => import('@/pages/admin/RatesPage')),
  },
  {
    path: paths.adminRoles,
    element: lazyPage(() => import('@/pages/admin/RolesPage')),
  },
  {
    path: paths.adminSettings,
    element: lazyPage(() => import('@/pages/admin/SettingsPage')),
  },
  {
    path: paths.adminAuditLogs,
    element: lazyPage(() => import('@/pages/admin/AuditLogsPage')),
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
    element: <ProtectedRoute space="admin" roles={['admin']} />,
    errorElement: <RouteError />,
    children: [{ element: <AdminLayout />, children: adminRoutes }],
  },

  /* Anciennes adresses conservées par courtoisie. */
  { path: '/catalogue', element: <Navigate to={paths.catalog} replace /> },

  /* Espace public — en dernier pour que son `*` ne capte pas les autres. */
  {
    path: paths.home,
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: publicRoutes,
  },
]);

export default router;
