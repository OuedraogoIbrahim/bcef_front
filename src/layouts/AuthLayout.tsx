/**
 * Coquille des écrans d'authentification, commune aux trois espaces.
 *
 * Deux colonnes sur desktop : le formulaire à gauche, un panneau de réassurance
 * à droite dont le contenu dépend de l'espace. Sur mobile, seul le formulaire
 * reste, l'argumentaire n'apporterait rien sur un petit écran.
 */

import { Link, Outlet } from 'react-router-dom';
import { ArrowLeftIcon, CheckIcon } from 'lucide-react';

import { Logo } from '@/components/shared/logo';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';
import type { AuthSpace } from '@/types/auth';

interface SpaceCopy {
  title: string;
  description: string;
  bullets: string[];
}

const COPY: Record<AuthSpace, SpaceCopy> = {
  client: {
    title: 'Trouvez le bon interlocuteur, directement',
    description:
      "Véhicules, électroménager, transport de marchandises et location avec chauffeur : BCEF rassemble les fournisseurs vérifiés du Burkina Faso.",
    bullets: [
      'Catalogue et prix consultables librement',
      'Un accès à vie unique pour joindre tous les fournisseurs',
      'Contact direct par téléphone, WhatsApp ou e-mail',
    ],
  },
  provider: {
    title: 'Donnez de la visibilité à votre offre',
    description:
      'Publiez vos véhicules, équipements ou prestations de transport et recevez les demandes des acheteurs sans intermédiaire.',
    bullets: [
      'Validation de vos annonces par BCEF',
      'Frais de publication fixes, sans commission sur les ventes',
      'Suivi du statut de chaque annonce en temps réel',
    ],
  },
  admin: {
    title: 'Administration BCEF',
    description:
      'Modération des annonces, vérification des fournisseurs, gestion de la flotte et des affectations de chauffeurs.',
    bullets: [
      'Validation des annonces et des pièces justificatives',
      'Pilotage des tarifs et du mode de paiement',
      "Journal d'activité complet",
    ],
  },
};

export interface AuthLayoutProps {
  space: AuthSpace;
}

export function AuthLayout({ space }: AuthLayoutProps) {
  const copy = COPY[space];

  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between gap-4">
          <Logo />
          <Link
            to={paths.home}
            className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeftIcon className="size-4" />
            Retour au site
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {PLATFORM.legalName}
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-center">
        {/* Halo décoratif : garde le panneau vivant sans image à charger. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-black/15 blur-3xl"
        />

        <div className="relative max-w-md space-y-6">
          <h2 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance">
            {copy.title}
          </h2>
          <p className="text-sm leading-relaxed text-primary-foreground/80">
            {copy.description}
          </p>
          <ul className="space-y-3">
            {copy.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/15">
                  <CheckIcon className="size-3" />
                </span>
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

export default AuthLayout;
