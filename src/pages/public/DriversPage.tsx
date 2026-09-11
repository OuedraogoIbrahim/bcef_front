/**
 * Vitrine « Chauffeurs professionnels ».
 *
 * Le vivier de chauffeurs est un référentiel interne : aucune route publique ne
 * l'expose et les affectations sont décidées par l'administration. La page est
 * donc éditoriale — elle explique le service et oriente vers la demande de
 * location ou vers le formulaire de contact pour une mise à disposition.
 */

import { Link } from 'react-router-dom';
import {
  BriefcaseIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  IdCardIcon,
  RouteIcon,
  UsersIcon,
} from 'lucide-react';

import { Section, SectionHeading } from '@/components/shared/section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/context/settings-context';
import { LICENSE_TYPE_OPTIONS } from '@/lib/constants';
import { paths } from '@/routes/paths';

/** Les deux formes de mise à disposition gérées par BCEF. */
const FORMULAS = [
  {
    icon: RouteIcon,
    title: 'Mission ponctuelle',
    description:
      "Un chauffeur affecté à un véhicule loué, pour un trajet ou une journée. Le chauffeur est inclus dans l'offre de location.",
    action: { label: 'Demander un véhicule', to: paths.clientNewRentalRequest },
  },
  {
    icon: BriefcaseIcon,
    title: 'Mise à disposition entreprise',
    description:
      'Un chauffeur détaché auprès de votre société pour une période déterminée. Les modalités sont établies au cas par cas.',
    action: { label: 'Nous contacter', to: paths.contact },
  },
];

const CHECKS = [
  {
    icon: IdCardIcon,
    title: 'Permis et identité vérifiés',
    description:
      'Catégorie de permis, validité et pièce d’identité contrôlées avant l’entrée au vivier.',
  },
  {
    icon: ClipboardCheckIcon,
    title: 'Expérience évaluée',
    description:
      'Années de conduite et type de véhicules maîtrisés consignés dans le dossier du chauffeur.',
  },
  {
    icon: CalendarClockIcon,
    title: 'Disponibilité suivie',
    description:
      'Chaque chauffeur est marqué disponible, en mission ou indisponible : aucune double affectation.',
  },
];

export function DriversPage() {
  const { platformName, supportEmail } = useSettings();

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Bandeau                                                           */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" className="pb-0">
        <div className="relative overflow-hidden rounded-2xl border bg-muted/50 px-6 py-10 sm:px-10 sm:py-14">
          <div
            aria-hidden
            className="absolute -bottom-24 -right-12 size-64 rounded-full bg-brand/10 blur-3xl"
          />
          <div className="relative max-w-2xl space-y-4">
            <Badge variant="secondary" className="gap-1.5">
              <UsersIcon className="size-3" />
              Chauffeurs professionnels
            </Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Des chauffeurs qualifiés, affectés par {platformName}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Nous constituons et suivons un vivier de chauffeurs vérifiés.
              L'affectation est décidée par notre équipe selon le véhicule, le
              trajet et la durée de la mission.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button render={<Link to={paths.rentals} />}>
                Louer avec chauffeur
              </Button>
              <Button variant="outline" render={<Link to={paths.contact} />}>
                Parler à un conseiller
              </Button>
            </div>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Formules                                                          */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Deux formules"
          title="Selon la durée de votre besoin"
          description="Une mission de location est réservée en ligne ; une mise à disposition longue durée passe par nos conseillers."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {FORMULAS.map((formula) => (
            <div
              key={formula.title}
              className="flex flex-col gap-3 rounded-xl border bg-card p-6"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-brand-muted text-brand-foreground">
                <formula.icon className="size-5" />
              </span>
              <h3 className="font-heading text-base font-semibold">
                {formula.title}
              </h3>
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                {formula.description}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                render={<Link to={formula.action.to} />}
              >
                {formula.action.label}
              </Button>
            </div>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Contrôles                                                         */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <SectionHeading
          centered
          eyebrow="Sélection"
          title="Ce que nous vérifions avant d'intégrer un chauffeur"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {CHECKS.map((check) => (
            <div key={check.title} className="rounded-xl border bg-card p-5">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <check.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">{check.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {check.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-xl border bg-card p-6">
          <h3 className="font-heading text-sm font-semibold">
            Catégories de permis couvertes
          </h3>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Précisez la catégorie attendue dans votre demande : nous affectons un
            chauffeur titulaire du permis correspondant.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {LICENSE_TYPE_OPTIONS.map((license) => (
              <Badge key={license.value} variant="outline" className="font-normal">
                {license.label}
              </Badge>
            ))}
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Chauffeurs — candidature                                          */}
      {/* ------------------------------------------------------------------ */}
      <Section width="narrow">
        <div className="rounded-2xl border border-dashed bg-brand-muted/40 p-6 text-center sm:p-8">
          <h2 className="font-heading text-xl font-semibold tracking-tight">
            Vous êtes chauffeur professionnel ?
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Les candidatures sont enregistrées par notre équipe. Envoyez votre
            profil, votre catégorie de permis et vos disponibilités à{' '}
            <a
              href={`mailto:${supportEmail}`}
              className="font-medium text-foreground underline underline-offset-4"
            >
              {supportEmail}
            </a>
            .
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            render={<Link to={paths.contact} />}
          >
            Formulaire de contact
          </Button>
        </div>
      </Section>
    </>
  );
}

export default DriversPage;
