/**
 * Coquille des ecrans d'authentification, commune aux trois espaces.
 *
 * Deux colonnes sur desktop : le formulaire a gauche, un panneau de reassurance
 * a droite dont le contenu depend de l'espace. Sur mobile, seul le formulaire
 * reste, l'argumentaire n'apporterait rien sur un petit ecran.
 */

import { Link, Outlet } from 'react-router-dom';
import { ArrowLeftIcon, CheckIcon, MailIcon, MessageCircleIcon, PhoneIcon } from 'lucide-react';

import { Logo } from '@/components/shared/logo';
import { Spinner } from '@/components/ui/spinner';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';
import type { AuthSpace } from '@/types/auth';

interface SpaceCopy {
  title: string;
  description: string;
  bullets: string[];
}

export interface AuthLayoutProps {
  space: AuthSpace;
}

export function AuthLayout({ space }: AuthLayoutProps) {
  const { platformName, supportPhone, supportWhatsapp, supportEmail, isLoading } = useSettings();

  // Attendre la réponse du serveur pour ne pas afficher des valeurs par défaut erronées au chargement
  if (isLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Spinner className="size-8 text-primary" />
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </div>
      </div>
    );
  }

  const name = platformName || PLATFORM.name;
  const phone = supportPhone;
  const whatsapp = supportWhatsapp;
  const email = supportEmail;
  const cleanPhone = phone ? phone.replace(/[^0-9+]/g, '') : '';
  const cleanWhatsapp = whatsapp ? whatsapp.replace(/[^0-9]/g, '') : '';
  const hasContacts = Boolean(phone || whatsapp || email);

  const copyMap: Record<AuthSpace, SpaceCopy> = {
    client: {
      title: 'Trouvez le bon interlocuteur, directement',
      description:
        `Véhicules, électroménager, transport de marchandises et location avec conducteur : ${name} rassemble les fournisseurs vérifiés du Burkina Faso.`,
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
        `Validation de vos annonces par ${name}`,
        'Frais de publication fixes, sans commission sur les ventes',
        'Suivi du statut de chaque annonce en temps réel',
      ],
    },
    admin: {
      title: `Administration ${name}`,
      description:
        'Modération des annonces, vérification des fournisseurs, gestion de la flotte et des affectations de conducteurs.',
      bullets: [
        'Validation des annonces et des pièces justificatives',
        'Pilotage des tarifs et du mode de paiement',
        "Journal d'activité complet",
      ],
    },
  };

  const copy = copyMap[space];

  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col p-6 sm:p-10">
        {/* En-tête : logo bien visible + lien retour */}
        <div className="flex items-center justify-between gap-4">
          <Logo size="lg" />
          <Link
            to={paths.home}
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeftIcon className="size-4" />
            Retour au site
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>

        {/* Contacts de la plateforme envoyés par le serveur */}
        {hasContacts ? (
          <div className="mt-4 rounded-xl border bg-muted/40 p-4">
            <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Contacts & Assistance — {name}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              {phone ? (
                <a
                  href={`tel:${cleanPhone}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 hover:text-primary transition-colors"
                  title="Appeler l'assistance"
                >
                  <PhoneIcon className="size-3.5 shrink-0 text-primary" />
                  <span>{phone}</span>
                </a>
              ) : null}

              {whatsapp ? (
                <a
                  href={`https://wa.me/${cleanWhatsapp}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 hover:text-emerald-600 transition-colors"
                  title="Contacter sur WhatsApp"
                >
                  <MessageCircleIcon className="size-3.5 shrink-0 text-emerald-600" />
                  <span>{whatsapp}</span>
                </a>
              ) : null}

              {email ? (
                <a
                  href={`mailto:${email}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 hover:text-primary transition-colors"
                  title="Envoyer un e-mail"
                >
                  <MailIcon className="size-3.5 shrink-0 text-primary" />
                  <span>{email}</span>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        <p className="mt-4 text-center text-xs text-muted-foreground">
          {new Date().getFullYear()} {name}
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-center">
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
