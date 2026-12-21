import { createClient } from '@neondatabase/neon-js';

const authUrl = (import.meta.env.VITE_NEON_AUTH_URL as string | undefined)?.trim() ?? '';
const dataApiUrl = (import.meta.env.VITE_NEON_DATA_API_URL as string | undefined)?.trim() ?? '';
export const allowedEmail = (
  (import.meta.env.VITE_ALLOWED_EMAIL as string | undefined)?.trim().toLowerCase() ?? ''
);

/**
 * True when both public Neon Auth and Neon Data API endpoints are configured.
 * Note: ONLY public HTTPS endpoints are ever used here — never database passwords
 * or postgresql:// connection strings.
 */
export const isNeonConfigured = Boolean(authUrl && dataApiUrl);

type NeonClientInstance = ReturnType<typeof createClient>;

let cachedClient: NeonClientInstance | null = null;

export function getNeonClient(): NeonClientInstance {
  if (!isNeonConfigured) {
    throw new Error(
      'Neon Auth and Data API URLs are not configured. Set VITE_NEON_AUTH_URL and VITE_NEON_DATA_API_URL.'
    );
  }
  if (!cachedClient) {
    cachedClient = createClient({
      auth: { url: authUrl },
      dataApi: { url: dataApiUrl },
    });
  }
  return cachedClient;
}
