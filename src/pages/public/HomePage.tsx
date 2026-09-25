/**
 * Accueil public. Trois rôles : expliquer en une phrase ce que fait BCEF,
 * envoyer vers le catalogue avec une recherche déjà amorcée, et rassurer sur
 * le modèle (mise en relation, transaction directe entre les parties).
 *
 * Les annonces mises en avant viennent du catalogue public ; la base pouvant
 * être vide, l'absence de résultat n'affiche pas d'erreur mais un état vide.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CarIcon,
  HandshakeIcon,
  KeyRoundIcon,
  PhoneCallIcon,
  SearchIcon,
  TruckIcon,
  UsersRoundIcon,
  WashingMachineIcon,
} from 'lucide-react';

import { ListingCard, ListingCardSkeleton } from '@/components/shared/listing-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Section, SectionHeading } from '@/components/shared/section';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { useAsync } from '@/hooks/use-async';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';

/** Les quatre univers de l'offre, tels que présentés au visiteur. */
const UNIVERSES = [
  {
    label: 'Véhicules',
    description: 'Neufs et occasions, particuliers et professionnels.',
    icon: CarIcon,
    to: `${paths.catalog}?type=product`,
  },
  {
    label: 'Électroménager',
    description: 'Équipement de la maison et du commerce.',
    icon: WashingMachineIcon,
    to: `${paths.catalog}?type=product`,
  },
  {
    label: 'Transport de marchandises',
    description: 'Transporteurs pour vos trajets, point à point.',
    icon: TruckIcon,
    to: paths.transport,
  },
  {
    label: 'Location avec conducteur',
    description: 'Flotte BCEF et partenaires, conducteurs qualifiés.',
    icon: UsersRoundIcon,
    to: paths.rentals,
  },
] as const;

/** Le parcours client, en trois temps. */
const STEPS = [
  {
    title: 'Parcourez librement',
    description:
      'Le catalogue et les prix sont visibles sans compte. Filtrez par catégorie, budget ou ville.',
    icon: SearchIcon,
  },
  {
    title: 'Activez votre accès',
    description:
      'Un règlement unique débloque à vie les coordonnées de tous les fournisseurs de la plateforme.',
    icon: KeyRoundIcon,
  },
  {
    title: 'Contactez en direct',
    description:
      'Téléphone, WhatsApp ou e-mail : vous négociez et concluez directement avec le fournisseur.',
    icon: PhoneCallIcon,
  },
] as const;

export function HomePage() {
  const { platformName } = useSettings();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  // Aperçu du catalogue : 8 annonces publiées, les plus récentes d'abord.
  const featured = useAsync(
    (signal) => catalogService.listings({ per_page: 8 }, signal),
    [],
  );

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const term = search.trim();
    navigate(term ? `${paths.catalog}?search=${encodeURIComponent(term)}` : paths.catalog);
  };

  const listings = featured.data?.data ?? [];

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                               */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden border-b bg-card">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-24 size-[28rem] rounded-full bg-primary/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 -left-32 size-96 rounded-full bg-brand/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:py-24">
          <p className="mb-4 inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
            <HandshakeIcon className="size-3.5 text-primary" />
            Mise en relation directe, sans commission sur vos transactions
          </p>

          <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            {PLATFORM.tagline}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Véhicules, électroménager, transport de marchandises et location avec
            conducteur : {platformName} rassemble les fournisseurs vérifiés du
            Burkina Faso et vous met en contact direct avec eux.
          </p>

          <form onSubmit={handleSearch} className="mx-auto mt-8 max-w-xl">
            <InputGroup className="h-11 rounded-xl bg-background shadow-sm">
              <InputGroupAddon>
                <SearchIcon className="text-muted-foreground" />
              </InputGroupAddon>
              <InputGroupInput
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Que recherchez-vous ? (Toyota Hilux, réfrigérateur, camion…)"
                aria-label="Rechercher une annonce"
                className="h-11 text-sm"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton type="submit" variant="default" size="sm">
                  Rechercher
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" size="sm" render={<Link to={paths.catalog} />}>
              Voir toutes les annonces
            </Button>
            <Button
              variant="ghost"
              size="sm"
              render={<Link to={paths.becomeProvider} />}
            >
              Je suis fournisseur
              <ArrowRightIcon />
            </Button>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Univers de l'offre                                                 */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide">
        <SectionHeading
          eyebrow="Nos domaines"
          title="Quatre univers, un seul point d'entrée"
          description="Chaque univers regroupe des fournisseurs dont les documents ont été vérifiés par BCEF."
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {UNIVERSES.map((universe) => (
            <Link
              key={universe.label}
              to={universe.to}
              className="group flex flex-col gap-3 rounded-xl border bg-card p-5 transition-all outline-none hover:border-primary/30 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <universe.icon className="size-5" />
              </span>
              <div className="space-y-1">
                <h3 className="font-heading text-sm font-semibold">{universe.label}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {universe.description}
                </p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
                Explorer
                <ArrowRightIcon className="size-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Annonces récentes                                                  */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" muted>
        <SectionHeading
          eyebrow="Catalogue"
          title="Annonces récentes"
          description="Les dernières offres publiées par nos fournisseurs."
          action={
            <Button variant="outline" size="sm" render={<Link to={paths.catalog} />}>
              Tout le catalogue
              <ArrowRightIcon />
            </Button>
          }
        />

        {featured.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <ListingCardSkeleton key={index} />
            ))}
          </div>
        ) : listings.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {listings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                to={paths.listing(listing.id)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchIcon}
            title="Aucune annonce pour le moment"
            description={
              featured.error
                ? "Le catalogue n'a pas pu être chargé. Réessayez dans un instant."
                : 'Les premières annonces apparaîtront ici dès leur publication.'
            }
            action={
              featured.error ? (
                <Button variant="outline" size="sm" onClick={() => void featured.reload()}>
                  Réessayer
                </Button>
              ) : (
                <Button size="sm" render={<Link to={paths.becomeProvider} />}>
                  Publier une annonce
                </Button>
              )
            }
          />
        )}
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Comment ça marche                                                  */}
      {/* ------------------------------------------------------------------ */}
      <Section>
        <SectionHeading
          centered
          eyebrow="Comment ça marche"
          title="Trois étapes, puis vous traitez en direct"
          description="BCEF ne s'interpose ni dans la négociation ni dans le paiement de votre achat."
        />

        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="relative flex flex-col gap-3 rounded-xl border bg-card p-5"
            >
              <span className="absolute top-4 right-4 font-heading text-3xl font-semibold text-muted-foreground/15">
                {index + 1}
              </span>
              <span className="grid size-10 place-items-center rounded-lg bg-brand-muted text-brand-foreground">
                <step.icon className="size-5" />
              </span>
              <h3 className="font-heading text-sm font-semibold">{step.title}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ------------------------------------------------------------------ */}
      {/* Appel à l'action fournisseur                                       */}
      {/* ------------------------------------------------------------------ */}
      <Section width="wide" className="pt-0">
        <div className="flex flex-col gap-6 overflow-hidden rounded-2xl border bg-primary p-8 text-primary-foreground sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div className="max-w-xl space-y-3">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
              <BadgeCheckIcon className="size-3.5" />
              Fournisseurs vérifiés
            </p>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance">
              Vous vendez, louez ou transportez ? Publiez votre offre.
            </h2>
            <p className="text-sm leading-relaxed text-primary-foreground/80">
              Des frais de publication fixes par annonce, connus à l'avance, et
              aucune commission sur vos ventes. Les demandes vous parviennent
              directement.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              variant="secondary"
              size="lg"
              render={<Link to={paths.becomeProvider} />}
            >
              Devenir fournisseur
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
              render={<Link to={paths.providerLogin} />}
            >
              J'ai déjà un compte
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}

export default HomePage;
