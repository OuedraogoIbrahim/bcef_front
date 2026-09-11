/**
 * Coquille commune aux trois espaces authentifiés (client, fournisseur, admin).
 *
 * Le contenu de la barre latérale est passé en configuration : la mise en page,
 * l'en-tête mobile, le menu de compte et la zone de contenu sont mutualisés.
 * Un bandeau d'alerte optionnel permet à chaque espace de remonter son action
 * bloquante — activation de l'accès à vie, vérification d'identité en attente.
 */

import { NavLink, Outlet, useLocation } from 'react-router-dom';
import type { ComponentType, ReactNode } from 'react';

import { Logo } from '@/components/shared/logo';
import { UserMenu } from '@/components/shared/user-menu';
import { useSettings } from '@/context/settings-context';
import type { UserMenuLink } from '@/components/shared/user-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

export interface DashboardNavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  /** Compteur affiché à droite (annonces à modérer, KYC en attente…). */
  badge?: number | string | null;
  /**
   * Par défaut un lien est actif sur ses sous-routes ; `exact` limite
   * l'activation à l'URL exacte (utile pour les racines d'espace).
   */
  exact?: boolean;
}

export interface DashboardNavGroup {
  label?: string;
  items: DashboardNavItem[];
}

export interface DashboardShellProps {
  /** Groupes de navigation de la barre latérale. */
  nav: DashboardNavGroup[];
  /** Liens du menu de compte (profil, paramètres…). */
  menuLinks?: UserMenuLink[];
  /** Bandeau affiché en haut du contenu (action requise, information). */
  banner?: ReactNode;
  /** Bloc libre en pied de barre latérale. */
  sidebarFooter?: ReactNode;
  /** Sous-titre affiché sous le logo (« Espace fournisseur »…). */
  subtitle?: string;
  className?: string;
}

export function DashboardShell({
  nav,
  menuLinks,
  banner,
  sidebarFooter,
  subtitle,
  className,
}: DashboardShellProps) {
  const location = useLocation();
  const { platformName } = useSettings();

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-1 py-1 group-data-[collapsible=icon]:px-0">
            <Logo compact className="group-data-[collapsible=icon]:mx-auto" />
            {subtitle ? (
              <span className="flex min-w-0 flex-col leading-none group-data-[collapsible=icon]:hidden">
                <span className="font-heading truncate text-sm font-semibold">
                  {platformName}
                </span>
                <span className="truncate text-[0.7rem] text-muted-foreground">
                  {subtitle}
                </span>
              </span>
            ) : null}
          </div>
        </SidebarHeader>

        <SidebarContent>
          {nav.map((group, index) => (
            <SidebarGroup key={group.label ?? `group-${index}`}>
              {group.label ? (
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              ) : null}
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const active = item.exact
                      ? location.pathname === item.to
                      : location.pathname === item.to ||
                        location.pathname.startsWith(`${item.to}/`);

                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          isActive={active}
                          tooltip={item.label}
                          render={<NavLink to={item.to} end={item.exact} />}
                        >
                          <item.icon />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                        {item.badge ? (
                          <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        {sidebarFooter ? (
          <SidebarFooter className="group-data-[collapsible=icon]:hidden">
            {sidebarFooter}
          </SidebarFooter>
        ) : null}

        <SidebarRail />
      </Sidebar>

      <SidebarInset className={cn('min-w-0', className)}>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md md:rounded-t-xl">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mr-1 h-5" />
          <div className="ml-auto">
            <UserMenu links={menuLinks} />
          </div>
        </header>

        {banner ? <div className="border-b px-4 py-3">{banner}</div> : null}

        <div className="flex-1 px-4 py-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default DashboardShell;
