/**
 * État vide générique — catalogue sans résultat, liste d'annonces vierge,
 * historique de paiements neuf. La base de données étant encore vide côté
 * backend, ces écrans sont la première chose que verra l'utilisateur.
 */

import type { ComponentType, ReactNode } from 'react';
import { InboxIcon } from 'lucide-react';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  /** Boutons d'action (créer une annonce, réinitialiser les filtres…). */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = InboxIcon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Empty className={cn('rounded-xl border border-dashed bg-card/40', className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon className="size-5" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}

export default EmptyState;
