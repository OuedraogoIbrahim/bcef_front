/**
 * Carte d'annonce — utilisée par le catalogue public, l'espace fournisseur et
 * le back-office. Le badge de statut n'apparaît que dans les espaces internes.
 */

import { Link } from 'react-router-dom';
import { ImageIcon, MapPinIcon, RouteIcon } from 'lucide-react';

import { PriceTag } from '@/components/shared/price-tag';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { storageUrl } from '@/lib/api-client';
import { CATEGORY_TYPE_LABEL } from '@/lib/constants';
import { truncate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Listing } from '@/types/models';

export interface ListingCardProps {
  listing: Listing;
  /** Destination du clic (par défaut le détail public). */
  to: string;
  /** Affiche le badge de cycle de vie (espaces fournisseur et admin). */
  showStatus?: boolean;
  /** Contenu additionnel en pied de carte (boutons d'action). */
  footer?: React.ReactNode;
  className?: string;
}

/** Image principale de l'annonce, à défaut la première disponible. */
function primaryImage(listing: Listing): string | null {
  const images = listing.images ?? [];
  const primary = images.find((image) => image.is_primary) ?? images[0];

  return primary ? storageUrl(primary.image_path) : null;
}

export function ListingCard({
  listing,
  to,
  showStatus = false,
  footer,
  className,
}: ListingCardProps) {
  const cover = primaryImage(listing);
  const imageCount = listing.images?.length ?? 0;
  const isTransport = Boolean(listing.origin && listing.destination);

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border bg-card transition-all hover:border-foreground/15 hover:shadow-lg hover:shadow-foreground/5',
        className,
      )}
    >
      <Link
        to={to}
        className="relative block aspect-[4/3] overflow-hidden bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {cover ? (
          <img
            src={cover}
            alt={listing.title}
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <ImageIcon className="size-8" />
          </span>
        )}

        {/* Nature de l'offre, portée par la catégorie. */}
        {listing.category ? (
          <Badge
            variant="secondary"
            className="absolute top-2 left-2 h-6 bg-background/85 px-2 backdrop-blur-sm"
          >
            {CATEGORY_TYPE_LABEL[listing.category.type]}
          </Badge>
        ) : null}

        {imageCount > 1 ? (
          <Badge
            variant="secondary"
            className="absolute right-2 bottom-2 h-6 bg-background/85 px-2 backdrop-blur-sm"
          >
            <ImageIcon /> {imageCount}
          </Badge>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm leading-snug font-medium">
            <Link
              to={to}
              className="outline-none hover:text-primary focus-visible:underline"
            >
              {listing.title}
            </Link>
          </h3>
          {showStatus ? <StatusBadge kind="listing" status={listing.status} /> : null}
        </div>

        {isTransport ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <RouteIcon className="size-3.5 shrink-0" />
            <span className="truncate">
              {listing.origin} → {listing.destination}
            </span>
          </p>
        ) : listing.user?.company?.city ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPinIcon className="size-3.5 shrink-0" />
            <span className="truncate">{listing.user.company.city}</span>
          </p>
        ) : null}

        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {truncate(listing.description, 110)}
        </p>

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <PriceTag value={listing.price} period={listing.price_period} />
        </div>

        {footer ? <div className="flex flex-wrap gap-2 pt-1">{footer}</div> : null}
      </div>
    </article>
  );
}

/** Squelette calqué sur la carte, pour les grilles en chargement. */
export function ListingCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="flex flex-col gap-2.5 p-3.5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="mt-1 h-5 w-1/3" />
      </div>
    </div>
  );
}

export default ListingCard;
