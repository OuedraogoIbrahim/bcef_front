/**
 * Page « À propos ».
 *
 * Purement éditoriale : elle explique le positionnement de mise en relation et,
 * surtout, où s'arrête la responsabilité de BCEF — un point qui doit être écrit
 * noir sur blanc puisque les transactions se concluent hors plateforme.
 */

import { Link } from 'react-router-dom';
import {
  BoxesIcon,
  BuildingIcon,
  CarIcon,
  HandshakeIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  ScaleIcon,
  TargetIcon,
  TruckIcon,
  UsersIcon,
} from 'lucide-react';

import { Section, SectionHeading } from '@/components/shared/section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { paths } from '@/routes/paths';

const DOMAINS = [
  {
    icon: CarIcon,
    title: 'Véhicules',
    description: 'Neufs et occasions, proposés par des vendeurs référencés.',
  },
  {
    icon: BoxesIcon,
    title: 'Électroménager',
    description: 'Équipement de la maison et du professionnel.',
  },
  {
    icon: TruckIcon,
    title: 'Transport de marchandises',
    description: 'Transporteurs couvrant les principaux axes du pays.',
  },
  {
    icon: CarIcon,
    title: 'Location de véhicules',
    description: 'Flotte BCEF et véhicules de partenaires, avec chauffeur.',
  },
  {
    icon: UsersIcon,
    title: 'Chauffeurs professionnels',
    description: 'Affectation de chauffeurs vérifiés pour missions et entreprises.',
  },
];

const PRINCIPLES = [
  {
    icon: HandshakeIcon,
    title: 'Nous mettons en relation',
    description:
      'BCEF rapproche une demande et une offre. La négociation, le paiement et la livraison se font directement entre les deux parties.',
  },
  {
    icon: TargetIcon,
    title: 'Nous vérifions les fournisseurs',
    description:
      "Chaque fournisseur dépose une pièce d'identité et les informations de son entreprise. Une annonce n'est diffusée qu'après validation par notre équipe.",
  },
  {
    icon: ScaleIcon,
    title: 'Nous restons en dehors de la transaction',
    description:
      "BCEF n'est ni vendeur, ni intermédiaire de paiement, ni garant. Nous ne percevons aucune commission sur les ventes conclues.",
  },
];

export function AboutPage() {
  const { platformName, supportPhone, supportEmail } = useSettings();

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Bandeau                                                           */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" className="pb-0">
        <div className="relative overflow-hidden rounded-2xl border bg-muted/50 px-6 py-10 sm:px-10 sm:py-14">
          <div
            aria-hidden
            className="absolute -top-24 -left-16 size-64 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative max-w-2xl space-y-4">
            <Badge variant="secondary">À propos</Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {platformName}, la place de marché de {PLATFORM.legalName}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {PLATFORM.tagline}. Nous réunissons au même endroit les vendeurs de
              véhicules et d'équipement, les transporteurs et les loueurs, pour
              que chaque demande trouve un interlocuteur fiable.
            </p>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Domaines couverts                                                 */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Nos domaines"
          title="Cinq activités, une seule plateforme"
          description="Un compte suffit pour parcourir l'ensemble du catalogue, quelle que soit la nature du besoin."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DOMAINS.map((domain) => (
            <div key={domain.title} className="rounded-xl border bg-card p-5">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-brand-muted text-brand-foreground">
                <domain.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">{domain.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {domain.description}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Notre rôle — et ses limites                                       */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <SectionHeading
          eyebrow="Notre rôle"
          title="Ce que nous faisons, ce que nous ne faisons pas"
          description="La clarté sur ce point protège autant les acheteurs que les fournisseurs."
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {PRINCIPLES.map((principle) => (
            <div key={principle.title} className="rounded-xl border bg-card p-6">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <principle.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">
                {principle.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {principle.description}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Modèle économique                                                 */}
      {/* ------------------------------------------------------------------ */}
      <Section width="default">
        <SectionHeading
          eyebrow="Modèle économique"
          title="Deux contributions, aucune commission"
          description="Nous ne prélevons rien sur le montant des transactions. La plateforme est financée par deux frais fixes et transparents."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border bg-card p-6">
            <h3 className="font-heading text-sm font-semibold">
              Côté acheteur — accès à vie
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Le catalogue et les prix sont consultables librement. Un règlement
              unique débloque définitivement les coordonnées de tous les
              fournisseurs, sans limite de durée ni d'annonces.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              render={<Link to={paths.register} />}
            >
              Créer un compte
            </Button>
          </div>

          <div className="space-y-2 rounded-xl border bg-card p-6">
            <h3 className="font-heading text-sm font-semibold">
              Côté fournisseur — frais de publication
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Chaque annonce est examinée par notre équipe. Les frais de
              publication ne sont dus qu'après validation : une annonce refusée ne
              coûte rien.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              render={<Link to={paths.becomeProvider} />}
            >
              Devenir fournisseur
            </Button>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Coordonnées                                                       */}
      {/* ------------------------------------------------------------------ */}
      <Section width="default" muted>
        <div className="rounded-2xl border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-1.5">
              <h2 className="font-heading text-lg font-semibold tracking-tight">
                {PLATFORM.legalName}
              </h2>
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <BuildingIcon className="size-4" />
                Exploitant de la plateforme {platformName}
              </p>
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPinIcon className="size-4" />
                {PLATFORM.city}
              </p>
            </div>

            <div className="space-y-2">
              <a
                href={`tel:${supportPhone.replace(/\s/g, '')}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <PhoneIcon className="size-4 text-muted-foreground" />
                {supportPhone}
              </a>
              <br />
              <a
                href={`mailto:${supportEmail}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <MailIcon className="size-4 text-muted-foreground" />
                {supportEmail}
              </a>
            </div>
          </div>

          <Separator className="my-6" />

          <Button size="sm" render={<Link to={paths.contact} />}>
            Nous écrire
          </Button>
        </div>
      </Section>
    </>
  );
}

export default AboutPage;
