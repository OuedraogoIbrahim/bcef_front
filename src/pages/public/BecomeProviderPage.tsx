/**
 * Page « Devenir fournisseur ».
 *
 * ⚠️ L'auto-inscription fournisseur n'existe pas côté backend : les comptes
 * fournisseurs sont créés par l'administration (`POST /v1/admin/users` avec le
 * rôle métier). La page présente donc le parcours réel — demande d'accès puis
 * ouverture du compte par BCEF — et non un formulaire d'inscription qui
 * échouerait.
 */

import { Link } from 'react-router-dom';
import {
  BadgeCheckIcon,
  BanknoteIcon,
  BoxesIcon,
  CarIcon,
  IdCardIcon,
  ImageIcon,
  MailIcon,
  PhoneIcon,
  SendIcon,
  TruckIcon,
  UsersIcon,
} from 'lucide-react';

import { Section, SectionHeading } from '@/components/shared/section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/context/settings-context';
import { ROLE_LABEL } from '@/lib/constants';
import { paths } from '@/routes/paths';
import type { RoleSlug } from '@/types/models';

/** Les quatre profils fournisseurs ouverts par l'administration. */
const PROFILES: Array<{
  role: RoleSlug;
  icon: typeof CarIcon;
  description: string;
}> = [
  {
    role: 'vehicle_seller',
    icon: CarIcon,
    description: 'Véhicules neufs et occasions, particuliers comme concessions.',
  },
  {
    role: 'appliance_seller',
    icon: BoxesIcon,
    description: 'Électroménager et équipement pour la maison ou le professionnel.',
  },
  {
    role: 'transporter',
    icon: TruckIcon,
    description: 'Transport de marchandises sur les axes que vous couvrez.',
  },
  {
    role: 'rental',
    icon: UsersIcon,
    description: 'Mise à disposition de véhicules en partenariat avec BCEF.',
  },
];

/** Parcours réel, de la demande à la diffusion. */
const STEPS = [
  {
    icon: SendIcon,
    title: 'Vous demandez un accès',
    description:
      'Par téléphone ou par e-mail, en précisant votre activité et votre ville. Notre équipe ouvre votre compte fournisseur.',
  },
  {
    icon: IdCardIcon,
    title: 'Vous complétez votre dossier',
    description:
      "Informations de l'entreprise et pièce d'identité du responsable. La vérification conditionne la publication.",
  },
  {
    icon: ImageIcon,
    title: 'Vous déposez vos annonces',
    description:
      'Descriptif, prix et photos. Chaque annonce part en validation auprès de notre équipe.',
  },
  {
    icon: BanknoteIcon,
    title: 'Vous réglez après validation',
    description:
      'Les frais de publication ne sont dus que si l\'annonce est acceptée. Le règlement déclenche la diffusion.',
  },
];

const ADVANTAGES = [
  {
    title: 'Aucune commission sur vos ventes',
    description:
      'Vous négociez et encaissez en direct. BCEF ne prélève rien sur le montant de la transaction.',
  },
  {
    title: 'Des acheteurs engagés',
    description:
      "Un acheteur qui vous contacte a réglé son accès : il ne vous joint pas par simple curiosité.",
  },
  {
    title: 'Un tarif fixe et connu',
    description:
      'Les frais de publication dépendent de votre activité et vous sont communiqués avant tout règlement.',
  },
  {
    title: 'Une modération qui vous protège',
    description:
      'Les annonces sont contrôlées avant diffusion : le catalogue reste crédible pour tout le monde.',
  },
];

export function BecomeProviderPage() {
  const { platformName, supportPhone, supportEmail } = useSettings();
  const requestSubject = encodeURIComponent(
    `[${platformName}] Demande d'accès fournisseur`,
  );

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Bandeau                                                           */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" className="pb-0">
        <div className="relative overflow-hidden rounded-2xl border bg-brand-muted/50 px-6 py-10 sm:px-10 sm:py-14">
          <div
            aria-hidden
            className="absolute -top-24 -right-16 size-72 rounded-full bg-brand/10 blur-3xl"
          />
          <div className="relative max-w-2xl space-y-4">
            <Badge variant="secondary" className="gap-1.5">
              <BadgeCheckIcon className="size-3" />
              Espace fournisseur
            </Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Vendez, louez ou transportez avec {platformName}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Publiez votre offre auprès d'acheteurs qualifiés partout au Burkina
              Faso. Vous ne payez qu'à la publication, et jamais de commission sur
              ce que vous vendez.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                nativeButton={false}
                render={
                  <a
                    href={`mailto:${supportEmail}?subject=${requestSubject}`}
                  />
                }
              >
                <MailIcon />
                Demander un accès
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a href={`tel:${supportPhone.replace(/\s/g, '')}`} />
                }
              >
                <PhoneIcon />
                {supportPhone}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Vous avez déjà un compte fournisseur ?{' '}
              <Link
                to={paths.providerLogin}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Se connecter
              </Link>
            </p>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Profils                                                           */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Profils"
          title="Quel type de fournisseur êtes-vous ?"
          description="Votre profil détermine les catégories que vous pouvez alimenter et le tarif de publication qui s'applique."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROFILES.map((profile) => (
            <div key={profile.role} className="rounded-xl border bg-card p-5">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <profile.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">
                {ROLE_LABEL[profile.role]}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {profile.description}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Parcours                                                          */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <SectionHeading
          eyebrow="Comment ça marche"
          title="Quatre étapes, de la demande à la diffusion"
        />
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="relative overflow-hidden rounded-xl border bg-card p-5"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -top-3 right-3 font-heading text-6xl font-bold text-foreground/5"
              >
                {index + 1}
              </span>
              <span className="relative mb-3 grid size-10 place-items-center rounded-xl bg-brand-muted text-brand-foreground">
                <step.icon className="size-5" />
              </span>
              <h3 className="relative font-heading text-sm font-semibold">
                {step.title}
              </h3>
              <p className="relative mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Avantages                                                         */}
      {/* ------------------------------------------------------------------ */}
      <Section width="default">
        <SectionHeading
          eyebrow="Pourquoi BCEF"
          title="Ce que vous y gagnez"
        />
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {ADVANTAGES.map((advantage) => (
            <div key={advantage.title} className="space-y-1.5">
              <dt className="flex items-start gap-2 font-heading text-sm font-semibold">
                <BadgeCheckIcon className="mt-0.5 size-4 shrink-0 text-brand-foreground" />
                {advantage.title}
              </dt>
              <dd className="pl-6 text-sm leading-relaxed text-muted-foreground">
                {advantage.description}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Appel final                                                       */}
      {/* ------------------------------------------------------------------ */}
      <Section width="narrow" muted>
        <div className="rounded-2xl border bg-card p-6 text-center sm:p-10">
          <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance">
            Prêt à publier votre première annonce ?
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Indiquez-nous votre activité et votre ville : nous ouvrons votre compte
            fournisseur et vous accompagnons sur la première publication.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              nativeButton={false}
              render={
                <a
                  href={`mailto:${supportEmail}?subject=${requestSubject}`}
                />
              }
            >
              <MailIcon />
              Demander un accès
            </Button>
            <Button variant="outline" render={<Link to={paths.contact} />}>
              Formulaire de contact
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}

export default BecomeProviderPage;
