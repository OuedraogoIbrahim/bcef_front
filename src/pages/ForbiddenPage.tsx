/**
 * Accès refusé — l'utilisateur est authentifié mais son rôle ne couvre pas la
 * route demandée. On propose un retour vers l'accueil de son propre espace.
 */

import { Link } from 'react-router-dom';
import { LockIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { paths } from '@/routes/paths';
import { SPACE_HOME_PATH } from '@/types/auth';

export function ForbiddenPage() {
  const { space } = useAuth();
  const home = space ? SPACE_HOME_PATH[space] : paths.home;

  return (
    <div className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <LockIcon className="size-5" />
      </span>

      <div className="space-y-1.5">
        <h1 className="font-heading text-xl font-semibold">Accès refusé</h1>
        <p className="text-sm text-muted-foreground">
          Votre compte n'a pas les droits nécessaires pour consulter cette page. Si
          vous pensez qu'il s'agit d'une erreur, contactez l'administrateur BCEF.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" render={<Link to={paths.home} />}>
          Aller au catalogue
        </Button>
        <Button size="sm" render={<Link to={home} />}>
          Retour à mon espace
        </Button>
      </div>
    </div>
  );
}

export default ForbiddenPage;
