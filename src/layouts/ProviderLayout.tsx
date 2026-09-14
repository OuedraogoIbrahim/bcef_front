/**
 * Espace fournisseur. Deux jalons conditionnent la publication : le profil
 * entreprise et la vérification d'identité. Le bandeau signale celui qui
 * manque, car sans eux les annonces ne peuvent pas être validées.
 */

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  BuildingIcon,
  CreditCardIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  PackageIcon,
  PlusIcon,
  ShieldCheckIcon,
  UserIcon,
} from 'lucide-react';

import { DashboardShell } from '@/layouts/DashboardShell';
import type { DashboardNavGroup } from '@/layouts/DashboardShell';
import type { UserMenuLink } from '@/components/shared/user-menu';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/status-badge';
import { paths } from '@/routes/paths';
import providerService from '@/services/provider.service';
import type { Company, IdentityDocument } from '@/types/models';

const NAV: DashboardNavGroup[] = [
  {
    items: [
      {
        label: 'Tableau de bord',
        to: paths.providerHome,
        icon: LayoutDashboardIcon,
        exact: true,
      },
      { label: 'Mes annonces', to: paths.providerListings, icon: PackageIcon },
      { label: 'Nouvelle annonce', to: paths.providerListingNew, icon: PlusIcon },
    ],
  },
  {
    label: 'Mon entreprise',
    items: [
      { label: 'Profil entreprise', to: paths.providerCompany, icon: BuildingIcon },
      { label: 'Vérification', to: paths.providerKyc, icon: ShieldCheckIcon },
      { label: 'Documents', to: paths.providerDocuments, icon: FileTextIcon },
    ],
  },
  {
    label: 'Facturation',
    items: [{ label: 'Mes paiements', to: paths.providerPayments, icon: CreditCardIcon }],
  },
];

const MENU_LINKS: UserMenuLink[] = [
  { label: 'Mon profil', to: paths.providerProfile, icon: <UserIcon /> },
  { label: 'Profil entreprise', to: paths.providerCompany, icon: <BuildingIcon /> },
];

export function ProviderLayout() {
  const [company, setCompany] = useState<Company | null | undefined>(undefined);
  const [kyc, setKyc] = useState<IdentityDocument | null | undefined>(undefined);

  // Deux appels légers au montage de l'espace : ils alimentent le bandeau
  // d'onboarding et évitent que chaque page les refasse.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const [companyResult, kycResult] = await Promise.allSettled([
        providerService.company(),
        providerService.kyc(),
      ]);

      if (cancelled) return;

      // Un échec (404 « pas encore renseigné », ou API muette) est traité comme
      // une absence : le bandeau invite alors à compléter l'étape.
      setCompany(companyResult.status === 'fulfilled' ? companyResult.value : null);
      setKyc(kycResult.status === 'fulfilled' ? kycResult.value : null);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardShell
      subtitle="Espace fournisseur"
      nav={NAV}
      menuLinks={MENU_LINKS}
      banner={<OnboardingBanner company={company} kyc={kyc} />}
    />
  );
}

function OnboardingBanner({
  company,
  kyc,
}: {
  company: Company | null | undefined;
  kyc: IdentityDocument | null | undefined;
}) {
  // Tant que les deux requêtes n'ont pas répondu, on n'affiche rien : un
  // bandeau qui apparaît puis disparaît est plus gênant qu'utile.
  if (company === undefined || kyc === undefined) return null;

  if (!company) {
    return (
      <Banner
        tone="brand"
        message="Complétez votre profil entreprise pour pouvoir publier des annonces."
        action={
          <Button size="sm" nativeButton={false} render={<Link to={paths.providerCompany} />}>
            Renseigner mon entreprise
          </Button>
        }
      />
    );
  }

  if (!kyc) {
    return (
      <Banner
        tone="brand"
        message="Transmettez votre pièce d'identité : la vérification est requise avant validation de vos annonces."
        action={
          <Button size="sm" nativeButton={false} render={<Link to={paths.providerKyc} />}>
            Envoyer ma pièce
          </Button>
        }
      />
    );
  }

  if (kyc.status === 'rejected') {
    return (
      <Banner
        tone="danger"
        message={
          kyc.rejection_reason
            ? `Pièce d'identité rejetée : ${kyc.rejection_reason}`
            : "Votre pièce d'identité a été rejetée. Transmettez un nouveau document."
        }
        action={
          <Button size="sm" nativeButton={false} render={<Link to={paths.providerKyc} />}>
            Corriger
          </Button>
        }
      />
    );
  }

  if (kyc.status === 'pending') {
    return (
      <Banner
        tone="info"
        message="Votre pièce d'identité est en cours de vérification par BCEF."
        action={<StatusBadge kind="identity" status={kyc.status} />}
      />
    );
  }

  return null;
}

const TONE_CLASS = {
  brand: 'border-brand/25 bg-brand-muted text-brand-foreground',
  info: 'border-sky-500/25 bg-sky-500/8 text-sky-900 dark:text-sky-200',
  danger: 'border-destructive/25 bg-destructive/8 text-destructive',
} as const;

function Banner({
  tone,
  message,
  action,
}: {
  tone: keyof typeof TONE_CLASS;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5 ${TONE_CLASS[tone]}`}
    >
      <p className="text-sm">{message}</p>
      {action}
    </div>
  );
}

export default ProviderLayout;
