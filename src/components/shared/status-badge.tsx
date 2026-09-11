/**
 * Badge d'état, piloté par les métadonnées de `lib/constants`.
 *
 * Tous les statuts métier (annonce, paiement, KYC, chauffeur, affectation,
 * document, demande de location) passent par ce composant afin qu'une même
 * situation ait toujours la même couleur dans l'application.
 */

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  DOCUMENT_ASSIGNMENT_STATUS_META,
  DRIVER_ASSIGNMENT_STATUS_META,
  DRIVER_STATUS_META,
  IDENTITY_STATUS_META,
  LISTING_STATUS_META,
  PAYMENT_STATUS_META,
  RENTAL_REQUEST_STATUS_META,
} from '@/lib/constants';
import type { StatusMeta, StatusTone } from '@/lib/constants';
import type {
  DocumentAssignmentStatus,
  DriverAssignmentStatus,
  DriverStatus,
  IdentityDocumentStatus,
  ListingStatus,
  PaymentStatus,
  RentalRequestStatus,
} from '@/types/models';

/** Palette des tons — teintes douces, lisibles en clair comme en sombre. */
const TONE_CLASS: Record<StatusTone, string> = {
  neutral: 'bg-foreground/5 text-foreground ring-1 ring-foreground/10',
  info: 'bg-sky-500/10 text-sky-700 ring-1 ring-sky-500/20 dark:text-sky-300',
  success:
    'bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-300',
  warning:
    'bg-amber-500/12 text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-300',
  danger:
    'bg-destructive/10 text-destructive ring-1 ring-destructive/20',
  muted: 'bg-muted text-muted-foreground ring-1 ring-border',
};

/** Registre des domaines de statut adressables par nom. */
const REGISTRY = {
  listing: LISTING_STATUS_META,
  payment: PAYMENT_STATUS_META,
  identity: IDENTITY_STATUS_META,
  driver: DRIVER_STATUS_META,
  assignment: DRIVER_ASSIGNMENT_STATUS_META,
  document: DOCUMENT_ASSIGNMENT_STATUS_META,
  rentalRequest: RENTAL_REQUEST_STATUS_META,
} as const;

/** Associe chaque domaine au type de statut qu'il accepte. */
interface StatusMap {
  listing: ListingStatus;
  payment: PaymentStatus;
  identity: IdentityDocumentStatus;
  driver: DriverStatus;
  assignment: DriverAssignmentStatus;
  document: DocumentAssignmentStatus;
  rentalRequest: RentalRequestStatus;
}

export type StatusKind = keyof StatusMap;

export type StatusBadgeProps<K extends StatusKind> = {
  kind: K;
  status: StatusMap[K];
  /** Affiche un point coloré devant le libellé. */
  withDot?: boolean;
  className?: string;
};

/** Résout les métadonnées, avec un repli neutre si le backend renvoie un état inconnu. */
export function resolveStatusMeta<K extends StatusKind>(
  kind: K,
  status: StatusMap[K],
): StatusMeta {
  const table = REGISTRY[kind] as Record<string, StatusMeta>;

  return table[status as string] ?? { label: String(status), tone: 'neutral' };
}

export function StatusBadge<K extends StatusKind>({
  kind,
  status,
  withDot = false,
  className,
}: StatusBadgeProps<K>) {
  const meta = resolveStatusMeta(kind, status);

  return (
    <Badge
      variant="outline"
      title={meta.description}
      className={cn('border-transparent', TONE_CLASS[meta.tone], className)}
    >
      {withDot ? (
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full bg-current opacity-70"
        />
      ) : null}
      {meta.label}
    </Badge>
  );
}

export default StatusBadge;
