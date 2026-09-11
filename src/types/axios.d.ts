/**
 * Options BCEF reconnues par les intercepteurs de `src/lib/api-client.ts`.
 * L'augmentation de module permet de les passer directement à
 * `apiClient.get(url, { space: 'admin' })` sans transtypage.
 */

import type { AuthSpace } from './auth';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** Force l'espace (et donc le token) au lieu de le déduire de l'URL. */
    space?: AuthSpace;
    /** N'injecte aucun token (appel strictement public). */
    skipAuth?: boolean;
    /** N'effectue ni purge de session ni redirection sur 401. */
    skipAuthRedirect?: boolean;
  }
}
