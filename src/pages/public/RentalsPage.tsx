/**
 * Vitrine « Location de véhicules avec conducteur ».
 *
 * Les offres de location sont créées exclusivement par BCEF (flotte propre ou
 * véhicules de partenaires) : la page se contente donc de filtrer le catalogue
 * sur `type=rental` et d'expliquer le parcours de réservation.
 */

import { Link } from 'react-router-dom';
import {
  BadgeCheckIcon,
  CarIcon,
  ClockIcon,
  UserCheckIcon,
} from 'lucide-react';

import { Section, SectionHeading } from '@/components/shared/section';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAsync } from '@/hooks/use-async';
import { useSettings } from '@/context/settings-context';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';

import { ListingCollection } from './listing-collection';

export function RentalsPage() {
  const { platformName } = useSettings();
  const name = platformName || 'BCEF';

  const guarantees = [
    {
      icon: BadgeCheckIcon,
      title: 'Véhicules vérifiés',
      description:
        `Flotte ${name} ou partenaires référencés : entretien et assurance contrôlés avant mise en location.`,
    },
    {
      icon: UserCheckIcon,
      title: 'Conducteurs qualifiés',
      description:
        `Permis en règle et expérience validée. Le conducteur est affecté par ${name} selon votre trajet.`,
    },
    {
      icon: ClockIcon,
      title: 'Réponse rapide',
      description:
        'Une demande envoyée est traitée par notre équipe puis confirmée avec le tarif définitif.',
    },
  ];

  const rentals = useAsync(
    (signal) =>
      catalogService.listings({ type: 'rental', per_page: 9 }, signal),
    [],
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
            className="absolute -top-24 -right-16 size-64 rounded-full bg-brand/10 blur-3xl"
          />
          <div className="relative max-w-2xl space-y-4">
            <Badge variant="secondary" className="gap-1.5">
              <CarIcon className="size-3" />
              Location avec conducteur
            </Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Un véhicule et un conducteur, pour la journée ou le trajet
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Berlines, 4×4, utilitaires et minibus. Vous décrivez votre besoin,
              {name} affecte le véhicule et le conducteur, puis vous confirme le
              tarif avant le départ.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                variant="outline"
                render={<Link to={`${paths.catalog}?type=rental`} />}
              >
                Parcourir les offres
              </Button>
            </div>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Offres disponibles                                                */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Catalogue"
          title="Véhicules proposés à la location"
          description="Les tarifs affichés sont indicatifs : le montant définitif dépend de la durée, du trajet et des options."
          action={
            <Button
              variant="outline"
              size="sm"
              render={<Link to={`${paths.catalog}?type=rental`} />}
            >
              Tout voir
            </Button>
          }
        />

        <ListingCollection
          listings={rentals.data?.data ?? []}
          isLoading={rentals.isLoading}
          error={rentals.error}
          onRetry={() => void rentals.reload()}
          skeletonCount={6}
          emptyTitle="Aucun véhicule en ligne pour le moment"
          emptyDescription="Notre flotte est en cours de mise en ligne. Envoyez une demande : nous revenons vers vous avec une proposition."
        />
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Garanties                                                         */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <SectionHeading
          centered
          eyebrow="Nos engagements"
          title={`Ce que ${name} prend en charge`}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {guarantees.map((item) => (
            <div key={item.title} className="rounded-xl border bg-card p-5">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-brand-muted text-brand-foreground">
                <item.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

export default RentalsPage;
