/**
 * Gardes de route.
 *
 * `RequireAuth` : accès réservé aux comptes connectés, quel que soit l'espace.
 * Toute page de l'application en dépend — seuls les écrans de connexion,
 * d'inscription et les pages d'erreur restent atteignables sans session.
 *
 * `ProtectedRoute` : en plus, exige un espace précis et éventuellement un rôle.
 * Trois cas :
 *  - session absente → redirection vers le login de l'espace, avec `?redirect=`
 *    pour revenir sur la page demandée après connexion ;
 *  - session d'un autre espace (un admin qui ouvre une URL fournisseur) →
 *    même traitement, la session courante n'est pas purgée ;
 *  - rôle insuffisant → page « accès refusé ».
 *
 * Dans les deux cas, un compte désactivé en cours de session est dérouté vers
 * l'écran dédié plutôt que vers le login : sa session reste valide côté
 * navigateur, c'est le serveur qui refuse les données.
 */

import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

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
  /**
   * Permission(s) requise(s). Si spécifié, l'utilisateur doit posséder au moins une de ces permissions.
   */
  permission?: string | string[];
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

/**
 * Garde minimale : il faut être connecté, peu importe l'espace.
 *
 * Sert les pages communes (accueil, catalogue, pages d'information) désormais
 * fermées aux visiteurs anonymes. Sans session, on renvoie vers la connexion
 * client : c'est l'entrée par défaut de la plateforme, les deux autres espaces
 * restent accessibles depuis les liens du pied de page.
 */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { isAuthenticated, isLoading, isDeactivated, space, hasLifetimeAccess, refreshUser } = useAuth();
  const location = useLocation();

  // Revalider le statut du compte à chaque navigation pour détecter une désactivation
  useEffect(() => {
    if (isAuthenticated) {
      void refreshUser().catch(() => undefined);
    }
  }, [location.pathname, isAuthenticated, refreshUser]);

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);

    return <Navigate to={`${paths.login}?redirect=${redirect}`} replace />;
  }

  if (isDeactivated) {
    return <Navigate to={paths.accountDeactivated} replace />;
  }

  // Un client doit d'abord régler son accès à vie pour pouvoir accéder aux pages publiques
  if (space === 'client' && !hasLifetimeAccess) {
    return <Navigate to={paths.clientActivate} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

export function ProtectedRoute({ space, roles, permission, children }: ProtectedRouteProps) {
  const {
    isAuthenticated,
    isLoading,
    isDeactivated,
    space: activeSpace,
    hasRole,
    hasPermission,
    refreshUser,
  } = useAuth();
  const location = useLocation();

  // Revalider le statut du compte à chaque navigation dans l'espace protégé
  useEffect(() => {
    if (isAuthenticated && activeSpace === space) {
      void refreshUser().catch(() => undefined);
    }
  }, [location.pathname, isAuthenticated, activeSpace, space, refreshUser]);

  // Tant que la session persistée n'est pas revalidée, on évite un aller-retour
  // vers le login qui ferait perdre la page demandée.
  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated || activeSpace !== space) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);

    return <Navigate to={`${SPACE_LOGIN_PATH[space]}?redirect=${redirect}`} replace />;
  }

  // Avant le contrôle de rôle : un compte désactivé n'a plus accès aux données,
  // ses droits ne sont donc plus la question.
  if (isDeactivated) {
    return <Navigate to={paths.accountDeactivated} replace />;
  }

  const allowed = roles ?? SPACE_ROLES[space];

  if (allowed.length > 0 && !hasRole(...allowed)) {
    return <Navigate to={paths.forbidden} replace />;
  }

  // Contrôle de permission si spécifiée
  if (permission) {
    const required = Array.isArray(permission) ? permission : [permission];
    if (!hasPermission(...required)) {
      return <Navigate to={paths.forbidden} replace />;
    }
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
  const { isAuthenticated, isLoading, isDeactivated, space: activeSpace, hasLifetimeAccess } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (isAuthenticated && activeSpace === space) {
    // Se reconnecter ne débloquerait rien : l'écran dédié porte la déconnexion,
    // qui seule permet de repartir d'une session propre.
    if (isDeactivated) {
      return <Navigate to={paths.accountDeactivated} replace />;
    }

    // Un client connecté qui n'a pas encore payé son accès à vie est dirigé vers l'activation
    if (space === 'client' && !hasLifetimeAccess) {
      return <Navigate to={paths.clientActivate} replace />;
    }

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
