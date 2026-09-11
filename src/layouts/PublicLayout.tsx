/**
 * Coquille de l'espace public : en-tête de navigation, contenu et pied de page.
 *
 * L'en-tête est contextuel — un visiteur anonyme voit les appels à l'action
 * « Se connecter » / « Devenir fournisseur », un client connecté retrouve son
 * menu de compte et, s'il n'a pas encore l'accès à vie, le rappel de
 * l'activation qui débloque les coordonnées des fournisseurs.
 */

import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  CreditCardIcon,
  MenuIcon,
  ReceiptTextIcon,
  SparklesIcon,
  UserIcon,
} from 'lucide-react';

import { Logo } from '@/components/shared/logo';
import { UserMenu } from '@/components/shared/user-menu';
import type { UserMenuLink } from '@/components/shared/user-menu';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useAuth } from '@/hooks/use-auth';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  to: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Annonces', to: paths.catalog },
  { label: 'Locations', to: paths.rentals },
  { label: 'Transport', to: paths.transport },
  { label: 'Chauffeurs', to: paths.drivers },
  { label: 'À propos', to: paths.about },
];

const CLIENT_MENU_LINKS: UserMenuLink[] = [
  { label: 'Mon espace', to: paths.clientHome, icon: <UserIcon /> },
  { label: 'Mes demandes', to: paths.clientRentalRequests, icon: <ReceiptTextIcon /> },
  { label: 'Mes paiements', to: paths.clientPayments, icon: <CreditCardIcon /> },
];

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    isActive
      ? 'bg-primary/8 text-primary'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  );
}

export function PublicLayout() {
  const { isAuthenticated, isClient, isProvider, isAdmin, hasLifetimeAccess } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Le tiroir mobile ne doit pas rester ouvert après une navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const showClientMenu = isAuthenticated && isClient;

  // Un admin ou un fournisseur déjà connecté ne doit pas se voir proposer
  // « Se connecter » : l'en-tête public le renvoie vers son propre espace.
  const backOfficeHome =
    isAuthenticated && !isClient
      ? isAdmin
        ? paths.adminHome
        : isProvider
          ? paths.providerHome
          : null
      : null;

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* Bandeau d'activation : seul rappel commercial de l'espace public. */}
      {showClientMenu && !hasLifetimeAccess ? (
        <div className="bg-brand-muted text-brand-foreground">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:text-sm">
            <span className="flex items-center gap-2">
              <SparklesIcon className="size-4 shrink-0" />
              Activez votre accès à vie pour contacter directement les fournisseurs.
            </span>
            <Button
              size="xs"
              variant="default"
              render={<Link to={paths.clientActivate} />}
            >
              Activer mon compte
            </Button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <Logo />

          <nav
            aria-label="Navigation principale"
            className="ml-4 hidden items-center gap-0.5 lg:flex"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {showClientMenu ? (
              <UserMenu links={CLIENT_MENU_LINKS} />
            ) : backOfficeHome ? (
              <Button size="sm" render={<Link to={backOfficeHome} />}>
                Mon espace
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden sm:inline-flex"
                  render={<Link to={paths.becomeProvider} />}
                >
                  Devenir fournisseur
                </Button>
                <Button size="sm" render={<Link to={paths.login} />}>
                  Se connecter
                </Button>
              </>
            )}

            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden"
                    aria-label="Ouvrir le menu"
                  />
                }
              >
                <MenuIcon />
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <SheetHeader>
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col gap-1 px-4 pb-4">
                  {NAV_ITEMS.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-primary/8 text-primary'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}

                  <Separator className="my-2" />

                  <NavLink
                    to={paths.becomeProvider}
                    className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Devenir fournisseur
                  </NavLink>
                  <NavLink
                    to={paths.contact}
                    className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Contact
                  </NavLink>
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <PublicFooter />
    </div>
  );
}

function PublicFooter() {
  const year = new Date().getFullYear();

  const { platformName, supportPhone, supportEmail } = useSettings();

  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo to={null} />
          <p className="max-w-xs text-sm text-muted-foreground">{PLATFORM.tagline}</p>
        </div>

        <FooterColumn
          title="Explorer"
          links={[
            { label: 'Toutes les annonces', to: paths.catalog },
            { label: 'Location de véhicules', to: paths.rentals },
            { label: 'Transport de marchandises', to: paths.transport },
            { label: 'Chauffeurs qualifiés', to: paths.drivers },
          ]}
        />

        <FooterColumn
          title="Professionnels"
          links={[
            { label: 'Devenir fournisseur', to: paths.becomeProvider },
            { label: 'Espace fournisseur', to: paths.providerLogin },
            { label: 'Administration', to: paths.adminLogin },
          ]}
        />

        <div className="space-y-2">
          <p className="text-sm font-medium">Contact</p>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            <li>{PLATFORM.city}</li>
            <li>
              <a
                href={`tel:${supportPhone.replace(/\s/g, '')}`}
                className="hover:text-foreground"
              >
                {supportPhone}
              </a>
            </li>
            <li>
              <a
                href={`mailto:${supportEmail}`}
                className="hover:text-foreground"
              >
                {supportEmail}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <Separator />

      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {year} {PLATFORM.legalName}. Tous droits réservés.
        </p>
        <p>
          {platformName} met en relation acheteurs et fournisseurs ; les transactions
          se concluent directement entre les parties.
        </p>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { label: string; to: string }[];
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {links.map((link) => (
          <li key={link.to}>
            <Link to={link.to} className="hover:text-foreground">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default PublicLayout;
