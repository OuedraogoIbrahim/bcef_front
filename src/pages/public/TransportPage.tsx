/**
 * Vitrine « Transport de marchandises ».
 *
 * Contrairement au filtre de ville du catalogue, `origin` et `destination` sont
 * de vrais paramètres du contrôleur client : la recherche de trajet est donc
 * envoyée au backend, et l'état vit dans la query string pour rester partageable.
 */

import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRightLeftIcon,
  PackageIcon,
  SearchIcon,
  ShieldCheckIcon,
  TruckIcon,
  WalletIcon,
} from 'lucide-react';

import { Section, SectionHeading } from '@/components/shared/section';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { useAsync } from '@/hooks/use-async';
import { CITY_OPTIONS } from '@/lib/constants';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';

import { ListingCollection } from './listing-collection';

const ARGUMENTS = [
  {
    icon: ShieldCheckIcon,
    title: 'Transporteurs identifiés',
    description:
      "Chaque transporteur a déposé ses pièces d'identité et les informations de son entreprise avant publication.",
  },
  {
    icon: WalletIcon,
    title: 'Tarif négocié en direct',
    description:
      'Le prix affiché sert de base : vous discutez le montant final directement avec le transporteur.',
  },
  {
    icon: PackageIcon,
    title: 'Tous types de marchandises',
    description:
      'Vrac, palettes, matériaux de construction, déménagement ou colis : chaque annonce précise ce qui est accepté.',
  },
];

export function TransportPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const origin = searchParams.get('depart');
  const destination = searchParams.get('arrivee');

  const listings = useAsync(
    (signal) =>
      catalogService.listings(
        {
          type: 'service',
          origin: origin ?? undefined,
          destination: destination ?? undefined,
          per_page: 9,
        },
        signal,
      ),
    [origin, destination],
  );

  /** Met à jour un bout du trajet sans toucher à l'autre. */
  const patchRoute = (key: 'depart' | 'arrivee', value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const swapRoute = () => {
    const next = new URLSearchParams(searchParams);
    if (origin) next.set('arrivee', origin);
    else next.delete('arrivee');
    if (destination) next.set('depart', destination);
    else next.delete('depart');
    setSearchParams(next, { replace: true });
  };

  const hasRoute = Boolean(origin || destination);

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Bandeau et recherche de trajet                                    */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" className="pb-0">
        <div className="relative overflow-hidden rounded-2xl border bg-muted/50 px-6 py-10 sm:px-10 sm:py-12">
          <div
            aria-hidden
            className="absolute -top-20 -left-16 size-64 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative space-y-6">
            <div className="max-w-2xl space-y-4">
              <Badge variant="secondary" className="gap-1.5">
                <TruckIcon className="size-3" />
                Transport de marchandises
              </Badge>
              <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Trouvez un transporteur pour votre trajet
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Sélectionnez votre ville de départ et d'arrivée pour voir les
                transporteurs qui couvrent l'itinéraire.
              </p>
            </div>

            <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-end">
              <Field>
                <FieldLabel htmlFor="transport-origin">Départ</FieldLabel>
                <SearchableSelect<string>
                  id="transport-origin"
                  options={CITY_OPTIONS}
                  value={origin}
                  onValueChange={(city) => patchRoute('depart', city)}
                  placeholder="Toutes les villes"
                  emptyMessage="Aucune ville."
                />
              </Field>

              <Button
                variant="ghost"
                size="icon"
                onClick={swapRoute}
                disabled={!hasRoute}
                aria-label="Inverser le départ et l'arrivée"
                className="hidden sm:inline-flex"
              >
                <ArrowRightLeftIcon />
              </Button>

              <Field>
                <FieldLabel htmlFor="transport-destination">Arrivée</FieldLabel>
                <SearchableSelect<string>
                  id="transport-destination"
                  options={CITY_OPTIONS}
                  value={destination}
                  onValueChange={(city) => patchRoute('arrivee', city)}
                  placeholder="Toutes les villes"
                  emptyMessage="Aucune ville."
                />
              </Field>

              <Button
                variant="outline"
                onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}
                disabled={!hasRoute}
              >
                Effacer
              </Button>
            </div>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Résultats                                                         */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Offres de transport"
          title={
            hasRoute
              ? `Trajets ${origin ?? 'toutes villes'} → ${destination ?? 'toutes villes'}`
              : 'Toutes les offres de transport'
          }
          description="Les coordonnées du transporteur se débloquent avec l'accès à vie, une seule fois pour toute la plateforme."
          action={
            <Button
              variant="outline"
              size="sm"
              render={<Link to={`${paths.catalog}?type=service`} />}
            >
              <SearchIcon />
              Recherche avancée
            </Button>
          }
        />

        <ListingCollection
          listings={listings.data?.data ?? []}
          isLoading={listings.isLoading}
          error={listings.error}
          onRetry={() => void listings.reload()}
          skeletonCount={6}
          emptyTitle={
            hasRoute ? 'Aucun transporteur sur ce trajet' : 'Aucune offre publiée'
          }
          emptyDescription={
            hasRoute
              ? 'Essayez un autre itinéraire, ou retirez une des deux villes pour élargir la recherche.'
              : 'Les premières offres de transport apparaîtront ici dès leur publication.'
          }
        />
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Arguments                                                         */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <div className="grid gap-4 sm:grid-cols-3">
          {ARGUMENTS.map((item) => (
            <div key={item.title} className="rounded-xl border bg-card p-5">
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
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

export default TransportPage;
