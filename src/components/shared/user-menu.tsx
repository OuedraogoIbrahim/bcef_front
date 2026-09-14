/**
 * Menu du compte connecté, partagé par les trois espaces. Le contenu s'adapte
 * à l'espace actif : les liens passés par le parent, le bloc identité et la
 * déconnexion sont communs.
 */

import { Link, useNavigate } from 'react-router-dom';
import { LogOutIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/use-auth';
import { ROLE_LABEL } from '@/lib/constants';
import { fullName, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { paths } from '@/routes/paths';
import { SPACE_LOGIN_PATH } from '@/types/auth';
import type { RoleSlug } from '@/types/models';

export interface UserMenuLink {
  label: string;
  to: string;
  icon?: ReactNode;
}

export interface UserMenuProps {
  links?: UserMenuLink[];
  /** Affiche le nom à côté de l'avatar (masqué sur mobile). */
  showName?: boolean;
  className?: string;
}

export function UserMenu({ links = [], showName = true, className }: UserMenuProps) {
  const { user, role, space, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const name = fullName(user);
  const firstRole = Array.isArray(user.roles) ? user.roles[0] : null;
  const roleName =
    typeof firstRole === 'object' && firstRole !== null && 'name' in firstRole
      ? (firstRole as { name: string }).name
      : null;
  const roleLabel = role
    ? (ROLE_LABEL[role as RoleSlug] ?? roleName ?? (typeof role === 'string' ? role : undefined))
    : undefined;

  const handleLogout = async () => {
    // La destination est calculée avant la purge : `space` repasse à null juste
    // après, et on veut renvoyer l'utilisateur sur le login de son espace.
    const target = space ? SPACE_LOGIN_PATH[space] : paths.home;

    await logout();
    navigate(target, { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className={cn('h-9 gap-2 px-1.5 pr-2.5', className)}
            aria-label="Ouvrir le menu du compte"
          />
        }
      >
        <Avatar className="size-6">
          <AvatarFallback className="text-[0.65rem]">{initials(user)}</AvatarFallback>
        </Avatar>
        {showName ? (
          <span className="hidden max-w-32 truncate text-sm sm:inline">{name}</span>
        ) : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <div className="px-1.5 py-1.5">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          {roleLabel ? (
            <p className="mt-1 truncate text-xs text-primary">{roleLabel}</p>
          ) : null}
        </div>

        {links.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            {links.map((link) => (
              <DropdownMenuItem key={link.to} render={<Link to={link.to} />}>
                {link.icon}
                {link.label}
              </DropdownMenuItem>
            ))}
          </>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handleLogout}>
          <LogOutIcon />
          Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default UserMenu;
