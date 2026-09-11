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

import { DashboardShell } from '@/layouts/DashboardShell';
import type { DashboardNavGroup } from '@/layouts/DashboardShell';
import type { UserMenuLink } from '@/components/shared/user-menu';
import { paths } from '@/routes/paths';
import adminService from '@/services/admin.service';
import type { AdminDashboardStats } from '@/types/models';

const MENU_LINKS: UserMenuLink[] = [
  { label: 'Paramètres', to: paths.adminSettings, icon: <SettingsIcon /> },
  { label: "Journal d'activité", to: paths.adminAuditLogs, icon: <ScrollTextIcon /> },
];

export function AdminLayout() {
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

  const nav = useMemo<DashboardNavGroup[]>(
    () => [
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
          },
          {
            label: "Pièces d'identité",
            to: paths.adminKyc,
            icon: ShieldCheckIcon,
            badge: stats?.kyc.pending || null,
          },
        ],
      },
      {
        label: 'Offre',
        items: [
          { label: 'Toutes les annonces', to: paths.adminListings, icon: PackageIcon },
          { label: 'Offres de location', to: paths.adminRentals, icon: CarIcon },
          { label: 'Partenaires', to: paths.adminRentalPartners, icon: HandshakeIcon },
          { label: 'Catégories', to: paths.adminCategories, icon: FolderTreeIcon },
        ],
      },
      {
        label: 'Opérations',
        items: [
          { label: 'Chauffeurs', to: paths.adminDrivers, icon: UsersIcon },
          { label: 'Affectations', to: paths.adminAssignments, icon: ListChecksIcon },
          { label: 'Documents', to: paths.adminDocuments, icon: FileTextIcon },
        ],
      },
      {
        label: 'Comptes & finances',
        items: [
          { label: 'Utilisateurs', to: paths.adminUsers, icon: UsersIcon },
          { label: 'Paiements', to: paths.adminPayments, icon: CreditCardIcon },
          { label: 'Tarifs de publication', to: paths.adminRates, icon: TagsIcon },
        ],
      },
      {
        label: 'Configuration',
        items: [
          { label: 'Rôles & permissions', to: paths.adminRoles, icon: KeyRoundIcon },
          { label: 'Paramètres', to: paths.adminSettings, icon: SettingsIcon },
          { label: "Journal d'activité", to: paths.adminAuditLogs, icon: ScrollTextIcon },
        ],
      },
    ],
    [stats],
  );

  return (
    <DashboardShell subtitle="Administration" nav={nav} menuLinks={MENU_LINKS} />
  );
}

export default AdminLayout;
