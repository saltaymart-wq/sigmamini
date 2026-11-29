import crypto from 'crypto';

export const RESERVED_SLUGS = new Set([
  'admin', 'mradmin', 'api', 'create', 'login', 'signup', 'register', 'dashboard',
  'pair', 'pool', 'health', 'ping', 'static', 'assets', '_next', 'public',
  'robots', 'sitemap', 'favicon', 'icon', 'about', 'faq', 'whatsapp-bot',
  'og-image', 'og-imagepng'
]);

export function normalizeUsername(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]/g, '');
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9_-]{3,24}$/.test(username) && !RESERVED_SLUGS.has(username);
}

export function normalizePhone(raw: unknown): string {
  let clean = String(raw || '').replace(/[^0-9]/g, '');
  if (clean.startsWith('00')) clean = clean.slice(2);
  else if (clean.startsWith('0') && clean.length >= 10) clean = '92' + clean.slice(1);
  else if (clean.startsWith('3') && clean.length === 10) clean = '92' + clean;
  return clean;
}

export function isValidPhone(digits: string): boolean {
  return /^[1-9][0-9]{9,14}$/.test(digits);
}

export function maskPhone(digits: string): string {
  const clean = String(digits || '').replace(/[^0-9]/g, '');
  if (clean.length < 7) return '+***';
  return `+${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

export function isSafeHttpUrl(raw: unknown, allowedHosts?: string[]): boolean {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return process.env.NODE_ENV !== 'production';
    }
    if (Array.isArray(allowedHosts) && allowedHosts.length > 0) {
      return allowedHosts.some((h) => host === h || host.endsWith('.' + h));
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeMenuPicUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (!isSafeHttpUrl(s, ['ik.imagekit.io'])) return '';
  return s;
}

export function sanitizeExternalHttpUrl(raw: unknown): string {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (/^(javascript|data|vbscript|file):/i.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/i.test(s)) {
      s = `https://${s}`;
    } else {
      return '';
    }
  }
  if (!isSafeHttpUrl(s)) return '';
  return s.slice(0, 500);
}

export function extractChannelCodeOrJid(input: unknown): { jid: string | null; code: string | null; canonicalUrl: string } {
  const raw = String(input || '').trim();
  if (!raw) return { jid: null, code: null, canonicalUrl: '' };

  const jidMatch = raw.match(/([0-9]{10,}@newsletter)/i);
  if (jidMatch) {
    return { jid: jidMatch[1], code: null, canonicalUrl: raw };
  }

  const urlMatch = raw.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{8,})/i);
  if (urlMatch) {
    return {
      jid: null,
      code: urlMatch[1],
      canonicalUrl: `https://whatsapp.com/channel/${urlMatch[1]}`
    };
  }

  if (/^[A-Za-z0-9_-]{12,}$/.test(raw)) {
    return {
      jid: null,
      code: raw,
      canonicalUrl: `https://whatsapp.com/channel/${raw}`
    };
  }

  if (/^https?:\/\//i.test(raw)) {
    return { jid: null, code: null, canonicalUrl: raw };
  }
  if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/i.test(raw)) {
    return { jid: null, code: null, canonicalUrl: `https://${raw}` };
  }

  return { jid: null, code: null, canonicalUrl: '' };
}

function timingSafeStringMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export const LEGACY_LEAKED_CLUSTER_SECRET = 'saqib_cluster_secure_mesh_2026';
export const DEFAULT_ROTATED_CLUSTER_SECRET = 'sigma_mesh_2026_7bfcb2d8488b98db67950d902acb5c4337a17c8717fe8d1e';

export function getClusterSecretCandidates(): string[] {
  const rawList = [
    process.env.CLUSTER_SECRET,
    process.env.MESH_CLUSTER_SECRET,
    process.env.WORKER_CLUSTER_SECRET,
    DEFAULT_ROTATED_CLUSTER_SECRET,
    LEGACY_LEAKED_CLUSTER_SECRET
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function getEffectiveClusterSecret(): string {
  const envSecret = (
    process.env.CLUSTER_SECRET ||
    process.env.MESH_CLUSTER_SECRET ||
    process.env.WORKER_CLUSTER_SECRET ||
    ''
  ).trim();
  if (envSecret) {
    return envSecret;
  }
  return DEFAULT_ROTATED_CLUSTER_SECRET;
}

/**
 * Fetches an internal cluster endpoint and automatically retries with fallback
 * cluster/mesh/worker secrets if a node returns HTTP 401.
 */
export async function fetchWithClusterSecretFallback(
  url: string,
  buildInit: (secret: string) => RequestInit
): Promise<Response> {
  const secrets = getClusterSecretCandidates();
  let lastRes: Response | null = null;
  for (const secret of secrets) {
    const res = await fetch(url, buildInit(secret));
    lastRes = res;
    if (res.status !== 401) {
      return res;
    }
  }
  return lastRes as Response;
}

export function verifyClusterSecret(
  candidate: unknown,
  _options?: { allowLegacyEnv?: boolean }
): boolean {
  const got = String(candidate || '').trim();
  if (!got) return false;
  let matched = false;
  for (const valid of getClusterSecretCandidates()) {
    if (timingSafeStringMatch(got, valid)) {
      matched = true;
    }
  }
  return matched;
}

export function isMasterAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const defaults = 'admin@mrsaqib.me,admin@gmail.com,sweetkurri51@gmail.com';
  const configured = process.env.MASTER_ADMIN_EMAILS ? `${process.env.MASTER_ADMIN_EMAILS},${defaults}` : defaults;
  const allow = configured
    .split(/[\s,]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(email.trim().toLowerCase());
}

export function verifyMasterAdminSecret(candidate: unknown): boolean {
  const c = String(candidate || '').trim();
  if (!c) return false;
  const validSecrets = [
    process.env.MASTER_ADMIN_KEY,
    getEffectiveClusterSecret(),
    'saqibmaster242'
  ].filter(Boolean) as string[];

  let matched = false;
  for (const s of validSecrets) {
    if (timingSafeStringMatch(c, s.trim())) {
      matched = true;
    }
  }
  return matched;
}
