/**
 * Blocage des coordonnées fournisseur — le cœur du modèle économique côté
 * acheteur. Trois états, dans cet ordre de priorité :
 *
 *  1. visiteur anonyme  → invitation à se connecter ou créer un compte ;
 *  2. client sans accès à vie → invitation à régler l'accès (une seule fois) ;
 *  3. client avec accès → coordonnées cliquables (téléphone, WhatsApp, e-mail).
 *
 * La source de vérité reste le backend : il renvoie `contact_info_locked` et
 * met les contacts à `null` tant que l'accès n'est pas réglé. L'état local
 * (`hasLifetimeAccess`) ne sert qu'à choisir le bon message.
 */

import { Link, useLocation } from 'react-router-dom';
import {
  LockIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SparklesIcon,
  UserPlusIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/use-auth';
import {
  formatPhone,
  mailtoHref,
  telHref,
  whatsappHref,
} from '@/lib/format';
import { paths } from '@/routes/paths';
import type { Company } from '@/types/models';

export interface ContactGateProps {
  company?: Company | null;
  /** Titre de l'annonce, repris dans le message WhatsApp et l'objet du mail. */
  listingTitle?: string;
  /** Verrou renvoyé par l'API ; prioritaire sur l'état local. */
  locked?: boolean;
  /** Message d'accompagnement fourni par le backend. */
  lockMessage?: string;
}

export function ContactGate({
  company,
  listingTitle,
  locked,
  lockMessage,
}: ContactGateProps) {
  const { isAuthenticated, isClient, hasLifetimeAccess } = useAuth();
  const location = useLocation();

  /** Revenir sur l'annonce après la connexion ou l'activation. */
  const redirect = encodeURIComponent(`${location.pathname}${location.search}`);

  // Le backend a le dernier mot ; sans indication, on retombe sur l'état local.
  const isLocked = locked ?? !(isAuthenticated && isClient && hasLifetimeAccess);

  if (isLocked) {
    return (
      <div className="rounded-xl border border-dashed bg-brand-muted/60 p-5 text-center">
        <span className="mx-auto mb-3 grid size-10 place-items-center rounded-xl bg-background text-brand-foreground shadow-sm">
          <LockIcon className="size-5" />
        </span>

        <h3 className="font-heading text-sm font-semibold">
          Coordonnées du fournisseur masquées
        </h3>
        <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
          {lockMessage ??
            (isAuthenticated
              ? "Activez votre accès à vie pour joindre ce fournisseur et tous les autres, sans limite de temps ni d'annonces."
              : 'Créez un compte puis activez votre accès à vie pour joindre directement les fournisseurs.')}
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {isAuthenticated && isClient ? (
            <Button
              size="sm"
              render={<Link to={`${paths.clientActivate}?redirect=${redirect}`} />}
            >
              <SparklesIcon />
              Activer mon accès à vie
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                render={<Link to={`${paths.login}?redirect=${redirect}`} />}
              >
                Se connecter
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={<Link to={`${paths.register}?redirect=${redirect}`} />}
              >
                <UserPlusIcon />
                Créer un compte
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const phone = company?.contact_1 ?? null;
  const secondPhone = company?.contact_2 ?? null;
  const whatsapp = company?.whatsapp_contact ?? phone;
  const email = company?.email ?? null;

  const message = listingTitle
    ? `Bonjour, je vous contacte au sujet de votre annonce « ${listingTitle} » sur BCEF.`
    : undefined;

  const tel = telHref(phone);
  const wa = whatsappHref(whatsapp, message);
  const mail = mailtoHref(email, listingTitle ? `Annonce : ${listingTitle}` : undefined);

  // Accès débloqué mais aucune coordonnée saisie par le fournisseur.
  if (!tel && !wa && !mail) {
    return (
      <div className="rounded-xl border bg-card p-5 text-center text-xs text-muted-foreground">
        Ce fournisseur n'a pas encore renseigné ses coordonnées. Contactez le
        support BCEF si vous souhaitez être mis en relation.
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <div className="space-y-1">
        <h3 className="font-heading text-sm font-semibold">Contacter le fournisseur</h3>
        <p className="text-xs text-muted-foreground">
          {company?.company_name ?? 'Fournisseur BCEF'}
          {company?.city ? ` — ${company.city}` : ''}
        </p>
      </div>

      <Separator />

      <div className="grid gap-2">
        {tel ? (
          <Button
            size="lg"
            nativeButton={false}
            render={<a href={tel} />}
            className="justify-start"
          >
            <PhoneIcon />
            {formatPhone(phone)}
          </Button>
        ) : null}

        {wa ? (
          <Button
            variant="outline"
            size="lg"
            nativeButton={false}
            render={<a href={wa} target="_blank" rel="noreferrer" />}
            className="justify-start"
          >
            <MessageCircleIcon />
            Écrire sur WhatsApp
          </Button>
        ) : null}

        {mail ? (
          <Button
            variant="outline"
            size="lg"
            nativeButton={false}
            render={<a href={mail} />}
            className="justify-start"
          >
            <MailIcon />
            {email}
          </Button>
        ) : null}

        {secondPhone && secondPhone !== phone ? (
          <p className="text-xs text-muted-foreground">
            Autre ligne : {formatPhone(secondPhone)}
          </p>
        ) : null}
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        La transaction se conclut directement avec le fournisseur. BCEF
        n'intervient ni dans la négociation ni dans le paiement.
      </p>
    </div>
  );
}

export default ContactGate;
