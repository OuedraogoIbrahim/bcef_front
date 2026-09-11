/** Route inexistante dans l'espace public. */

import { Link } from 'react-router-dom';
import { CompassIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { paths } from '@/routes/paths';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
        <CompassIcon className="size-5" />
      </span>

      <div className="space-y-1.5">
        <p className="font-heading text-3xl font-semibold tracking-tight">404</p>
        <h1 className="font-heading text-lg font-semibold">Page introuvable</h1>
        <p className="text-sm text-muted-foreground">
          Cette adresse n'existe pas ou l'annonce que vous cherchiez n'est plus
          diffusée.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" render={<Link to={paths.home} />}>
          Accueil
        </Button>
        <Button size="sm" render={<Link to={paths.catalog} />}>
          Parcourir les annonces
        </Button>
      </div>
    </div>
  );
}

export default NotFoundPage;
