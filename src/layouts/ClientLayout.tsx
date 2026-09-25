/**
 * Espace client. La barre latérale reste courte : le client ne gère qu'un
 * compte, des demandes de location et l'historique de ses paiements.
 * Le bandeau met en avant l'activation de l'accès à vie tant qu'elle manque.
 */

import { Link } from 'react-router-dom';
import {
  CreditCardIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  SearchIcon,
  SparklesIcon,
  UserIcon,
} from 'lucide-react';

import { DashboardShell } from '@/layouts/DashboardShell';
import type { DashboardNavGroup } from '@/layouts/DashboardShell';
import type { UserMenuLink } from '@/components/shared/user-menu';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { paths } from '@/routes/paths';

const NAV: DashboardNavGroup[] = [
  {
    items: [
      {
        label: 'Tableau de bord',
        to: paths.clientHome,
        icon: LayoutDashboardIcon,
        exact: true,
      },
      // { label: 'Demandes de location', to: paths.clientRentalRequests, icon: ListChecksIcon },
      { label: 'Mes paiements', to: paths.clientPayments, icon: CreditCardIcon },
    ],
  },
  {
    label: 'Compte',
    items: [
      { label: 'Accès à vie', to: paths.clientActivate, icon: SparklesIcon },
      { label: 'Mon profil', to: paths.clientProfile, icon: UserIcon },
    ],
  },
  {
    label: 'Catalogue',
    items: [{ label: 'Parcourir les annonces', to: paths.catalog, icon: SearchIcon }],
  },
];

const MENU_LINKS: UserMenuLink[] = [
  { label: 'Mon profil', to: paths.clientProfile, icon: <UserIcon /> },
  { label: 'Mes paiements', to: paths.clientPayments, icon: <CreditCardIcon /> },
];

export function ClientLayout() {
  const { hasLifetimeAccess } = useAuth();

  const banner = hasLifetimeAccess ? null : (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/25 bg-brand-muted px-3 py-2.5 text-brand-foreground">
      <p className="flex items-center gap-2 text-sm">
        <SparklesIcon className="size-4 shrink-0" />
        <span>
          Votre accès à vie n'est pas encore actif : activez-le pour accéder aux annonces
          et contacter directement les fournisseurs.
        </span>
      </p>
      <Button size="sm" render={<Link to={paths.clientActivate} />}>
        Activer maintenant
      </Button>
    </div>
  );

  return (
    <DashboardShell
      subtitle="Espace client"
      nav={NAV}
      menuLinks={MENU_LINKS}
      banner={banner}
    />
  );
}

export default ClientLayout;
