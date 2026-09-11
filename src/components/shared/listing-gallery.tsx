/**
 * Galerie d'une annonce : carrousel principal et bande de vignettes.
 *
 * L'image marquée `is_primary` ouvre la galerie ; les vignettes pilotent le
 * carrousel via l'API Embla exposée par le composant Shadcn.
 */

import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import type { CarouselApi } from '@/components/ui/carousel';
import { storageUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { ListingImage } from '@/types/models';

export interface ListingGalleryProps {
  images?: ListingImage[];
  /** Texte alternatif de base ; l'index est ajouté automatiquement. */
  alt: string;
  className?: string;
}

/** Image principale d'abord, puis l'ordre d'affichage du backend. */
function orderImages(images: ListingImage[]): ListingImage[] {
  return [...images].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
}

export function ListingGallery({ images = [], alt, className }: ListingGalleryProps) {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  const ordered = orderImages(images);

  useEffect(() => {
    if (!api) return;

    const sync = () => setCurrent(api.selectedScrollSnap());
    sync();
    api.on('select', sync);

    return () => {
      api.off('select', sync);
    };
  }, [api]);

  if (ordered.length === 0) {
    return (
      <div
        className={cn(
          'grid aspect-[4/3] place-items-center rounded-xl border bg-muted text-muted-foreground',
          className,
        )}
      >
        <span className="flex flex-col items-center gap-2 text-xs">
          <ImageIcon className="size-8" />
          Aucune photo fournie
        </span>
      </div>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      <Carousel setApi={setApi} opts={{ loop: ordered.length > 1 }}>
        <CarouselContent>
          {ordered.map((image, index) => (
            <CarouselItem key={image.id}>
              <div className="aspect-[4/3] overflow-hidden rounded-xl border bg-muted">
                <img
                  src={storageUrl(image.image_path) ?? undefined}
                  alt={`${alt} — photo ${index + 1}`}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  className="size-full object-cover"
                />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>

        {ordered.length > 1 ? (
          <>
            <CarouselPrevious className="left-3 bg-background/90 backdrop-blur-sm" />
            <CarouselNext className="right-3 bg-background/90 backdrop-blur-sm" />
            <span className="absolute right-3 bottom-3 rounded-full bg-background/85 px-2 py-0.5 text-xs font-medium backdrop-blur-sm">
              {current + 1} / {ordered.length}
            </span>
          </>
        ) : null}
      </Carousel>

      {ordered.length > 1 ? (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {ordered.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => api?.scrollTo(index)}
              aria-label={`Voir la photo ${index + 1}`}
              aria-current={index === current}
              className={cn(
                'size-16 shrink-0 overflow-hidden rounded-lg border transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                index === current
                  ? 'border-primary ring-2 ring-primary/25'
                  : 'opacity-70 hover:opacity-100',
              )}
            >
              <img
                src={storageUrl(image.image_path) ?? undefined}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default ListingGallery;
