/**
 * Back-office administrateur. La navigation est dense : elle est découpée en
 * groupes métier (modération, offre, opérations, configuration) pour rester
 * lisible. Les compteurs de la barre latérale viennent des statistiques du
 * tableau de bord, chargées une fois à l'entrée dans l'espace.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheckIcon,
  CarIcon,
  CreditCardIcon,
  FileTextIcon,
  FolderTreeIcon,
  HandshakeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  PackageIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TagsIcon,
  UsersIcon,
} from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { DashboardShell } from '@/layouts/DashboardShell';
import type { DashboardNavGroup } from '@/layouts/DashboardShell';
import type { UserMenuLink } from '@/components/shared/user-menu';
import { paths } from '@/routes/paths';
import adminService from '@/services/admin.service';
import type { AdminDashboardStats } from '@/types/models';

export function AdminLayout() {
  const { hasPermission } = useAuth();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);

  useEffect(() => {
    let cancelled = false;

    adminService
      .dashboard()
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        // Les compteurs sont un confort : leur absence ne bloque pas la navigation.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const menuLinks = useMemo<UserMenuLink[]>(() => {
    const candidateLinks: (UserMenuLink & { permission: string })[] = [
      {
        label: 'Paramètres',
        to: paths.adminSettings,
        icon: <SettingsIcon />,
        permission: 'manage_settings',
      },
      {
        label: "Journal d'activité",
        to: paths.adminAuditLogs,
        icon: <ScrollTextIcon />,
        permission: 'view_audit_logs',
      },
    ];

    return candidateLinks.filter((link) => hasPermission(link.permission));
  }, [hasPermission]);

  const nav = useMemo<DashboardNavGroup[]>(() => {
    const rawGroups = [
      {
        items: [
          {
            label: 'Tableau de bord',
            to: paths.adminHome,
            icon: LayoutDashboardIcon,
            exact: true,
          },
        ],
      },
      {
        label: 'Modération',
        items: [
          {
            label: 'Annonces à valider',
            to: paths.adminModeration,
            icon: BadgeCheckIcon,
            badge: stats?.listings.pending_validation || null,
            permission: 'validate_listings',
          },
          {
            label: "Pièces d'identité",
            to: paths.adminKyc,
            icon: ShieldCheckIcon,
            badge: stats?.kyc.pending || null,
            permission: 'verify_identity',
          },
        ],
      },
      {
        label: 'Offre',
        items: [
          {
            label: 'Toutes les annonces',
            to: paths.adminListings,
            icon: PackageIcon,
            permission: 'validate_listings',
          },
          {
            label: 'Offres de location',
            to: paths.adminRentals,
            icon: CarIcon,
            permission: 'publish_rental',
          },
          {
            label: 'Partenaires',
            to: paths.adminRentalPartners,
            icon: HandshakeIcon,
            permission: 'manage_rental_partners',
          },
          {
            label: 'Catégories',
            to: paths.adminCategories,
            icon: FolderTreeIcon,
            permission: 'manage_categories',
          },
        ],
      },
      {
        label: 'Opérations',
        items: [
          {
            label: 'Conducteurs',
            to: paths.adminDrivers,
            icon: UsersIcon,
            permission: 'manage_drivers',
          },
          {
            label: 'Affectations',
            to: paths.adminAssignments,
            icon: ListChecksIcon,
            permission: 'assign_drivers',
          },
          {
            label: 'Documents',
            to: paths.adminDocuments,
            icon: FileTextIcon,
            permission: 'send_documents',
          },
        ],
      },
      {
        label: 'Comptes & finances',
        items: [
          {
            label: 'Utilisateurs',
            to: paths.adminUsers,
            icon: UsersIcon,
            permission: 'manage_users',
          },
          {
            label: 'Paiements',
            to: paths.adminPayments,
            icon: CreditCardIcon,
            permission: 'manage_payments',
          },
          {
            label: 'Tarifs de publication',
            to: paths.adminRates,
            icon: TagsIcon,
            permission: 'manage_publication_rates',
          },
        ],
      },
      {
        label: 'Configuration',
        items: [
          {
            label: 'Rôles & permissions',
            to: paths.adminRoles,
            icon: KeyRoundIcon,
            permission: 'manage_roles',
          },
          {
            label: 'Paramètres',
            to: paths.adminSettings,
            icon: SettingsIcon,
            permission: 'manage_settings',
          },
          {
            label: "Journal d'activité",
            to: paths.adminAuditLogs,
            icon: ScrollTextIcon,
            permission: 'view_audit_logs',
          },
        ],
      },
    ];

    return rawGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !('permission' in item) || hasPermission(item.permission as string),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [stats, hasPermission]);

  return (
    <DashboardShell subtitle="Administration" nav={nav} menuLinks={menuLinks} />
  );
}

export default AdminLayout;
