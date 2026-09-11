/**
 * Garde de route par espace et par rôle.
 *
 * Trois cas :
 *  - session absente → redirection vers le login de l'espace, avec `?redirect=`
 *    pour revenir sur la page demandée après connexion ;
 *  - session d'un autre espace (un admin qui ouvre une URL fournisseur) →
 *    même traitement, la session courante n'est pas purgée ;
 *  - rôle insuffisant → page « accès refusé ».
 */

import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { paths } from '@/routes/paths';
import { SPACE_LOGIN_PATH, SPACE_ROLES } from '@/types/auth';
import type { AuthSpace } from '@/types/auth';
import type { RoleSlug } from '@/types/models';
import { Spinner } from '@/components/ui/spinner';

export interface ProtectedRouteProps {
  /** Espace requis pour accéder à la branche de routes. */
  space: AuthSpace;
  /**
   * Restriction supplémentaire par rôle. Par défaut, tous les rôles de
   * l'espace sont admis.
   */
  roles?: (RoleSlug | string)[];
  children?: ReactNode;
}

function FullPageLoader() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner className="size-6 text-muted-foreground" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}

export function ProtectedRoute({ space, roles, children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, space: activeSpace, hasRole } = useAuth();
  const location = useLocation();

  // Tant que la session persistée n'est pas revalidée, on évite un aller-retour
  // vers le login qui ferait perdre la page demandée.
  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated || activeSpace !== space) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);

    return <Navigate to={`${SPACE_LOGIN_PATH[space]}?redirect=${redirect}`} replace />;
  }

  const allowed = roles ?? SPACE_ROLES[space];

  if (allowed.length > 0 && !hasRole(...allowed)) {
    return <Navigate to={paths.forbidden} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Inverse de la garde : empêche d'afficher un écran de connexion à un
 * utilisateur déjà authentifié sur cet espace.
 */
export function GuestRoute({
  space,
  children,
}: {
  space: AuthSpace;
  children?: ReactNode;
}) {
  const { isAuthenticated, isLoading, space: activeSpace } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (isAuthenticated && activeSpace === space) {
    const params = new URLSearchParams(location.search);
    const redirect = params.get('redirect');

    return <Navigate to={redirect || spaceHome(space)} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

function spaceHome(space: AuthSpace): string {
  if (space === 'admin') return paths.adminHome;
  if (space === 'provider') return paths.providerHome;
  return paths.clientHome;
}

export default ProtectedRoute;
