export const DEFAULT_BACKEND_URL = 'https://saqib-mini-3-c540db8ae8f4.herokuapp.com';
const LEGACY_BACKEND_RE = /(sigmaminibot|sigmamd|sigmmd|sihmdmd|sigdmamd|saqibmd)/i;

/**
 * Resolves the configured SIGMA MINI backend origin without trailing slashes.
 * Restricts resolution to server-configured environment variables to avoid SSRF.
 */
export function getBackendBaseUrl(): string {
  const raw =
    process.env.SIGMA_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    DEFAULT_BACKEND_URL;

  try {
    const parsed = new URL(raw.trim());
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || LEGACY_BACKEND_RE.test(parsed.host)) {
      return DEFAULT_BACKEND_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BACKEND_URL;
  }
}

/**
 * Extracts and normalizes international phone digits (auto-formats 03xx Pakistan numbers).
 */
export function normalizePhoneDigits(raw: string): string {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('03') && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  } else if (digits.startsWith('3') && digits.length === 10) {
    digits = `92${digits}`;
  }
  return digits;
}

export interface BackendFetchResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  pingMs: number;
  rawText?: string;
}

/**
 * Fetches JSON from the upstream SIGMA MINI Heroku backend with strict timeout and RTT tracking.
 */
export async function fetchBackendJson<T = Record<string, unknown>>(
  pathname: string,
  timeoutMs = 12000
): Promise<BackendFetchResult<T>> {
  const baseUrl = getBackendBaseUrl();
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const t0 = performance.now();

  const res = await fetch(`${baseUrl}${normalizedPath}`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SigmaMini-NextFrontend/1.0',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const pingMs = Math.max(1, Math.round(performance.now() - t0));
  const rawText = await res.text();
  let data: T | null = null;
  try {
    data = JSON.parse(rawText) as T;
  } catch {
    data = null;
  }

  return { ok: res.ok, status: res.status, data, pingMs, rawText };
}
