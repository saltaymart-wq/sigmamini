import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://yitbcymbhnyviyvdhkmo.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_nSGI0QWO9U5k1yUOLjFH4g_4LjARuDX';

let cachedAdmin: SupabaseClient | null = null;
let cachedBrowser: SupabaseClient | null = null;

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  return url.trim();
}

export function getSupabaseAnonKey(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY).trim();
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdmin) return cachedAdmin;
  const url = getSupabaseUrl();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error('Server Supabase configuration missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  }
  cachedAdmin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cachedAdmin;
}

export function getSupabaseBrowser(): SupabaseClient {
  if (cachedBrowser) return cachedBrowser;
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    throw new Error('Supabase client env missing (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).');
  }
  cachedBrowser = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  return cachedBrowser;
}

/**
 * Returns a valid Supabase browser session, automatically refreshing the JWT
 * when forceRefresh is requested or within 60 seconds of expiry.
 */
export async function getFreshSession(forceRefresh = false): Promise<Session | null> {
  const supabase = getSupabaseBrowser();
  if (forceRefresh) {
    const { data, error } = await supabase.auth.refreshSession();
    return error ? null : (data?.session ?? null);
  }

  const { data, error } = await supabase.auth.getSession();
  const session = data?.session ?? null;
  if (error || !session) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = session.expires_at ?? 0;
  if (!session.access_token || !expiresAt || expiresAt - nowSec <= 60) {
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    if (!refreshErr && refreshed?.session) {
      return refreshed.session;
    }
    return expiresAt > nowSec ? session : null;
  }

  return session;
}

/**
 * Resolves the creator's username slug from auth metadata or the creators table.
 */
export async function resolveCreatorUsernameForUser(
  supabase: SupabaseClient,
  user: User | null | undefined
): Promise<string | null> {
  if (!user) return null;
  const metaSlug = typeof user.user_metadata?.username === 'string'
    ? user.user_metadata.username.trim().toLowerCase()
    : '';
  if (metaSlug) return metaSlug;

  const { data } = await supabase
    .from('creators')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  const rowSlug = typeof data?.username === 'string' ? data.username.trim().toLowerCase() : '';
  return rowSlug || null;
}

/**
 * Performs a fetch with a fresh Supabase Bearer token, forcing one session
 * refresh and retry if the backend returns HTTP 401.
 */
export async function fetchWithFreshAuth(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response | null> {
  let session = await getFreshSession();
  if (!session?.access_token) return null;

  const buildHeaders = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return headers;
  };

  const res = await fetch(input, {
    ...init,
    headers: buildHeaders(session.access_token)
  });

  if (res.status === 401) {
    session = await getFreshSession(true);
    if (!session?.access_token) return res;
    return fetch(input, {
      ...init,
      headers: buildHeaders(session.access_token)
    });
  }

  return res;
}

export async function getAuthenticatedCreatorFromRequest(authHeader: string | null) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}
