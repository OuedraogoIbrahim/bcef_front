/**
 * Grille d'annonces d'une page thématique (locations, transport).
 *
 * Mutualise ce que le catalogue fait déjà — squelettes, erreur, vide, liens —
 * mais sans filtres ni pagination : ces pages sont des vitrines qui renvoient
 * vers le catalogue complet pour affiner.
 */

import { Link } from 'react-router-dom';
import { SearchXIcon } from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { ListingCard, ListingCardSkeleton } from '@/components/shared/listing-card';
import { Button } from '@/components/ui/button';
import { paths } from '@/routes/paths';
import type { Listing } from '@/types/models';

export interface ListingCollectionProps {
  listings: Listing[];
  isLoading: boolean;
  error?: string | null;
  onRetry: () => void;
  /** Nombre de cartes fantômes pendant le chargement. */
  skeletonCount?: number;
  /** Texte affiché quand la collection est vide (hors erreur). */
  emptyTitle: string;
  emptyDescription: string;
}

export function ListingCollection({
  listings,
  isLoading,
  error,
  onRetry,
  skeletonCount = 6,
  emptyTitle,
  emptyDescription,
}: ListingCollectionProps) {
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <ListingCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title="Chargement impossible"
        description={error}
        action={
          <Button size="sm" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    );
  }

  if (listings.length === 0) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={
          <Button variant="outline" size="sm" render={<Link to={paths.catalog} />}>
            Voir toutes les annonces
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((listing) => (
        <ListingCard
          key={listing.id}
          listing={listing}
          to={paths.listing(listing.id)}
        />
      ))}
    </div>
  );
}

export default ListingCollection;
