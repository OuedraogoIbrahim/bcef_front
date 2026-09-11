/**
 * Modale de confirmation pour les actions irréversibles : rejet d'une annonce,
 * suppression d'un chauffeur, archivage. L'action asynchrone est portée par la
 * modale elle-même, qui gère l'état de chargement et ne se ferme qu'en cas de
 * succès — une erreur laisse l'utilisateur sur place avec son message.
 */

import { useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { TriangleAlertIcon } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Contenu libre entre la description et les boutons (champ de motif…). */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Action exécutée à la confirmation. La modale attend sa résolution. */
  onConfirm: () => void | Promise<void>;
  /** Style destructeur pour le bouton de confirmation. */
  destructive?: boolean;
  /** Bloque la confirmation (motif obligatoire non saisi, par exemple). */
  confirmDisabled?: boolean;
  icon?: ComponentType<{ className?: string }>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  onConfirm,
  destructive = false,
  confirmDisabled = false,
  icon: Icon = TriangleAlertIcon,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);

  const handleConfirm = async () => {
    setPending(true);

    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // L'appelant a déjà notifié l'erreur : on garde la modale ouverte pour
      // permettre une nouvelle tentative.
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Pas de fermeture au clic extérieur pendant l'appel réseau.
        if (pending) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia
            className={cn(destructive && 'bg-destructive/10 text-destructive')}
          >
            <Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? (
            <AlertDialogDescription>{description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>

        {children ? <div className="space-y-3">{children}</div> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending || confirmDisabled}
            onClick={handleConfirm}
          >
            {pending ? <Spinner /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default ConfirmDialog;
