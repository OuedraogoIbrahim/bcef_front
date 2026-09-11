/**
 * Petites primitives de chargement de données.
 *
 * L'application ne dépend pas d'une librairie de cache : les écrans sont
 * majoritairement des listes rechargées à la navigation. Ces deux hooks
 * couvrent les besoins réels — une ressource chargée au montage (`useAsync`) et
 * une action déclenchée par l'utilisateur (`useAsyncAction`) — avec gestion de
 * l'annulation, du message d'erreur et des erreurs de validation 422.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { getErrorMessage, getValidationErrors } from '@/lib/api-client';

export interface AsyncState<T> {
  data: T | null;
  /** Vrai pendant le tout premier chargement. */
  isLoading: boolean;
  /** Vrai pendant un rechargement, données précédentes conservées. */
  isRefreshing: boolean;
  error: string | null;
  /** Relance la requête. */
  reload: () => Promise<void>;
  /** Écrase les données localement (après une mutation optimiste). */
  setData: (data: T | null) => void;
}

/**
 * Charge une ressource au montage et à chaque changement de `deps`.
 * `fetcher` doit être stable ou dépendre uniquement de `deps`.
 */
export function useAsync<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: unknown[] = [],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // `loaded` distingue le premier chargement d'un rechargement : on garde la
  // liste affichée pendant qu'une nouvelle page arrive.
  const loaded = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;

    if (loaded.current) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const result = await fetcherRef.current(current.signal);
      if (current.signal.aborted) return;

      setData(result);
      loaded.current = true;
    } catch (cause) {
      if (current.signal.aborted) return;
      setError(getErrorMessage(cause));
    } finally {
      if (!current.signal.aborted) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void run();

    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, isLoading, isRefreshing, error, reload: run, setData };
}

export interface AsyncAction<TArgs extends unknown[], TResult> {
  run: (...args: TArgs) => Promise<TResult | null>;
  isPending: boolean;
  error: string | null;
  /** Erreurs champ par champ issues d'un 422 Laravel. */
  fieldErrors: Record<string, string[]>;
  reset: () => void;
}

/**
 * Encapsule une mutation : état d'attente, message d'erreur global et
 * erreurs de validation prêtes à être passées à `FormField`.
 */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
): AsyncAction<TArgs, TResult> {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const actionRef = useRef(action);
  actionRef.current = action;

  const run = useCallback(async (...args: TArgs): Promise<TResult | null> => {
    setIsPending(true);
    setError(null);
    setFieldErrors({});

    try {
      return await actionRef.current(...args);
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      setError(getErrorMessage(cause));

      return null;
    } finally {
      setIsPending(false);
    }
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setFieldErrors({});
  }, []);

  return { run, isPending, error, fieldErrors, reset };
}
