/**
 * Écran d'attente des routes chargées à la demande, et bornes d'erreur.
 * Toutes les pages étant en `lazy()`, ce fallback est le premier rendu visible
 * lors d'une navigation vers un morceau de code encore non téléchargé.
 */

import { Link, useRouteError, isRouteErrorResponse } from 'react-router-dom';
import { RotateCwIcon, TriangleAlertIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { paths } from '@/routes/paths';

export function RouteFallback() {
  return (
    <div className="flex min-h-[60svh] flex-col items-center justify-center gap-3">
      <Spinner className="size-6 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Chargement…</p>
    </div>
  );
}

/** Bordure d'erreur de route : évite l'écran blanc sur un chunk manquant. */
export function RouteError() {
  const error = useRouteError();

  const status = isRouteErrorResponse(error) ? error.status : undefined;
  const message = isRouteErrorResponse(error)
    ? error.statusText || error.data
    : error instanceof Error
      ? error.message
      : null;

  return (
    <div className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <TriangleAlertIcon className="size-5" />
      </span>

      <div className="space-y-1.5">
        <h1 className="font-heading text-lg font-semibold">
          {status === 404 ? 'Page introuvable' : 'Une erreur est survenue'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {status === 404
            ? "Cette page n'existe pas ou a été déplacée."
            : 'La page n’a pas pu être affichée. Réessayez ou revenez à l’accueil.'}
        </p>
        {message && status !== 404 ? (
          <p className="text-xs break-words text-muted-foreground/80">{message}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RotateCwIcon />
          Recharger
        </Button>
        <Button size="sm" nativeButton={false} render={<Link to={paths.home} />}>
          Retour à l'accueil
        </Button>
      </div>
    </div>
  );
}

export default RouteFallback;
