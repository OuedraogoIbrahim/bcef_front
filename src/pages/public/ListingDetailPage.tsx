/**
 * Détail d'une annonce publique.
 *
 * Deux colonnes sur desktop : la galerie et le descriptif à gauche, le prix et
 * le bloc de contact à droite (collant au scroll). Le bloc de contact est le
 * point de bascule du modèle économique : `ContactGate` décide s'il affiche
 * les coordonnées ou l'invitation à activer l'accès à vie, sur la base du
 * verrou `contact_info_locked` renvoyé par l'API.
 */

import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  BuildingIcon,
  CalendarIcon,
  MapPinIcon,
  PackageIcon,
  RouteIcon,
  SearchXIcon,
  ShieldCheckIcon,
  TagIcon,
} from 'lucide-react';

import { ContactGate } from '@/components/shared/contact-gate';
import { EmptyState } from '@/components/shared/empty-state';
import { ListingGallery } from '@/components/shared/listing-gallery';
import { PriceTag } from '@/components/shared/price-tag';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsync } from '@/hooks/use-async';
import { CATEGORY_TYPE_LABEL, OWNER_TYPE_LABEL } from '@/lib/constants';
import { formatDate, formatNumber } from '@/lib/format';
import { catalogService } from '@/services/catalog.service';
import { paths } from '@/routes/paths';
import { useSettings } from '@/context/settings-context';
import type { Company, Listing, ListingAttributes } from '@/types/models';

/**
 * Libellés des attributs libres les plus courants. Une clé absente de la table
 * est simplement humanisée (`fuel_type` → « Fuel type ») : la colonne JSON est
 * libre et le backend peut y déposer n'importe quel champ.
 */
const ATTRIBUTE_LABEL: Record<string, string> = {
  brand: 'Marque',
  model: 'Modèle',
  year: 'Année',
  mileage: 'Kilométrage',
  fuel: 'Carburant',
  fuel_type: 'Carburant',
  transmission: 'Transmission',
  color: 'Couleur',
  seats: 'Places',
  doors: 'Portes',
  power: 'Puissance',
  engine: 'Moteur',
  condition: 'État',
  warranty: 'Garantie',
  capacity: 'Capacité',
  voltage: 'Tension',
  energy_class: 'Classe énergétique',
  dimensions: 'Dimensions',
  weight: 'Poids',
  vehicle_type: 'Type de véhicule',
  max_load: 'Charge maximale',
  plate: 'Immatriculation',
  with_driver: 'Avec chauffeur',
};

function attributeLabel(key: string): string {
  if (ATTRIBUTE_LABEL[key]) return ATTRIBUTE_LABEL[key];

  const spaced = key.replace(/[_-]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function attributeValue(value: ListingAttributes[string]): string {
  if (value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (typeof value === 'number') return formatNumber(value);

  return String(value);
}

/** Ligne d'une fiche technique. */
function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Skeleton className="aspect-[4/3] rounded-xl" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Métadonnées transverses affichées sous le titre. */
function MetaRow({ listing }: { listing: Listing }) {
  const city = listing.user?.company?.city;
  const isTransport = Boolean(listing.origin && listing.destination);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {listing.category ? (
        <span className="inline-flex items-center gap-1.5">
          <TagIcon className="size-3.5" />
          {listing.category.name}
        </span>
      ) : null}

      {isTransport ? (
        <span className="inline-flex items-center gap-1.5">
          <RouteIcon className="size-3.5" />
          {listing.origin} → {listing.destination}
        </span>
      ) : city ? (
        <span className="inline-flex items-center gap-1.5">
          <MapPinIcon className="size-3.5" />
          {city}
        </span>
      ) : null}

      {listing.published_at ? (
        <span className="inline-flex items-center gap-1.5">
          <CalendarIcon className="size-3.5" />
          Publiée le {formatDate(listing.published_at)}
        </span>
      ) : null}
    </div>
  );
}

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  // const { platformName, supportPhone, supportWhatsapp, supportEmail } = useSettings();
  const { supportPhone, supportWhatsapp, supportEmail } = useSettings();

  const request = useAsync(
    (signal) => catalogService.listing(id ?? '', signal),
    [id],
  );

  if (request.isLoading) return <DetailSkeleton />;

  const listing = request.data;

  if (!listing) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <EmptyState
          icon={SearchXIcon}
          title="Annonce introuvable"
          description={
            request.error ??
            "Cette annonce n'est plus diffusée ou l'adresse est incorrecte."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void request.reload()}
              >
                Réessayer
              </Button>
              <Button size="sm" render={<Link to={paths.catalog} />}>
                Retour au catalogue
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const attributes = Object.entries(listing.attributes ?? {}).filter(
    ([, value]) => value !== null && value !== '',
  );

  /**
   * Annonce publiée par l'admin (user_id null) → fournisseur BCEF.
   * On construit un objet Company factice avec les coordonnées de support
   * pour que ContactGate et le bloc fournisseur affichent les bonnes infos.
   */
  const isAdminListing = !listing.user;
  const bcefCompany: Company = {
    id: 0,
    user_id: 0,
    company_name: "BCEF",
    // company_name: platformName,
    contact_1: supportPhone || null,
    whatsapp_contact: supportWhatsapp || null,
    email: supportEmail || null,
    city: null,
    description: null,
  };
  const company: Company | null = listing.user?.company ?? (isAdminListing ? bcefCompany : null);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <Button
        variant="ghost"
        size="sm"
        className="mb-4 -ml-1.5"
        render={<Link to={paths.catalog} />}
      >
        <ArrowLeftIcon />
        Toutes les annonces
      </Button>

      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        {/* --------------------------------------------------------------- */}
        {/* Colonne principale                                             */}
        {/* --------------------------------------------------------------- */}
        <div className="min-w-0 space-y-6">
          <ListingGallery images={listing.images} alt={listing.title} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {listing.category ? (
                <Badge variant="secondary">
                  {CATEGORY_TYPE_LABEL[listing.category.type]}
                </Badge>
              ) : null}
              {listing.owner_type ? (
                <Badge variant="outline">
                  <ShieldCheckIcon className="size-3" />
                  {OWNER_TYPE_LABEL[listing.owner_type]}
                </Badge>
              ) : null}
            </div>

            <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {listing.title}
            </h1>

            <MetaRow listing={listing} />
          </div>

          <Separator />

          <section className="space-y-2">
            <h2 className="font-heading text-sm font-semibold">Description</h2>
            <div
              className="prose-listing text-sm leading-relaxed text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: listing.description }}
            />
          </section>

          {attributes.length > 0 ? (
            <section className="space-y-2">
              <h2 className="font-heading text-sm font-semibold">
                Caractéristiques
              </h2>
              <dl className="grid gap-x-8 rounded-xl border bg-card px-4 py-2 sm:grid-cols-2">
                {attributes.map(([key, value]) => (
                  <div key={key} className="border-b last:border-b-0 sm:border-b-0">
                    <SpecRow label={attributeLabel(key)} value={attributeValue(value)} />
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {listing.cargo_type ? (
            <section className="space-y-2">
              <h2 className="font-heading text-sm font-semibold">
                Marchandises acceptées
              </h2>
              <p className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-2 text-sm">
                <PackageIcon className="size-4 text-muted-foreground" />
                {listing.cargo_type}
              </p>
            </section>
          ) : null}
        </div>

        {/* --------------------------------------------------------------- */}
        {/* Colonne latérale — prix et contact                             */}
        {/* --------------------------------------------------------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <p className="text-xs text-muted-foreground">Prix demandé</p>
            <PriceTag
              value={listing.price}
              period={listing.price_period}
              size="xl"
              className="block"
            />
            {listing.price_period === 'estimate' ? (
              <p className="text-xs text-muted-foreground">
                Le fournisseur établira un devis selon votre besoin.
              </p>
            ) : null}
          </div>

          <ContactGate
            company={company}
            listingTitle={listing.title}
            locked={listing.contact_info_locked}
            lockMessage={listing.contact_unlock_message}
          />

          {company ? (
            <div className="space-y-2 rounded-xl border bg-card p-5">
              <h3 className="font-heading text-sm font-semibold">Le fournisseur</h3>
              <p className="inline-flex items-center gap-1.5 text-sm">
                <BuildingIcon className="size-4 text-muted-foreground" />
                {company.company_name}
              </p>
              <p></p>
              {company.city ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPinIcon className="size-3.5" />
                  {[company.address, company.city].filter(Boolean).join(', ')}
                </p>
              ) : null}
              {company.description ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {company.description}
                </p>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

export default ListingDetailPage;
