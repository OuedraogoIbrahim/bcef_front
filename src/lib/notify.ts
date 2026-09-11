/**
 * Wrapper sur le gestionnaire de toasts Base UI, pour n'avoir qu'une seule
 * façon de notifier dans toute l'application.
 */

import { toast } from '@/components/ui/toast';
import { getErrorMessage } from './api-client';

interface NotifyOptions {
  description?: string;
  /** Durée en ms ; 0 pour un toast persistant. */
  timeout?: number;
}

export const notify = {
  success(title: string, options?: NotifyOptions) {
    return toast.add({ title, type: 'success', ...options });
  },

  error(title: string, options?: NotifyOptions) {
    return toast.add({ title, type: 'error', timeout: 8000, ...options });
  },

  info(title: string, options?: NotifyOptions) {
    return toast.add({ title, type: 'info', ...options });
  },

  warning(title: string, options?: NotifyOptions) {
    return toast.add({ title, type: 'warning', ...options });
  },

  loading(title: string, options?: NotifyOptions) {
    return toast.add({ title, type: 'loading', timeout: 0, ...options });
  },

  /** Ferme un toast obtenu via `notify.loading()`. */
  dismiss(id: string) {
    toast.close(id);
  },

  /**
   * Affiche l'erreur d'un appel API. Les 422 ne sont pas notifiées par défaut :
   * elles s'affichent directement sous les champs du formulaire.
   */
  apiError(error: unknown, fallback?: string) {
    return this.error(getErrorMessage(error, fallback));
  },
};

export default notify;
