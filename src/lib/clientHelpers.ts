export const RESERVED_SLUGS = new Set([
  'admin', 'admin-panel', 'mradmin', 'api', 'create', 'login', 'signup', 'register',
  'dashboard', 'pair', 'pool', 'health', 'ping', 'static', 'assets', '_next',
  'public', 'robots', 'sitemap', 'favicon', 'icon', 'about', 'faq', 'whatsapp-bot',
  'og-image', 'og-imagepng', 'bot'
]);

export function normalizeClientUsername(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]/g, '');
}

export function sanitizeClientHttpUrl(raw: unknown): string {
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
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString().slice(0, 500);
  } catch {
    return '';
  }
}

export function resolveBotUsernameFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const q = new URLSearchParams(window.location.search);
  const fromQuery = normalizeClientUsername(q.get('u') || '');
  if (fromQuery && !RESERVED_SLUGS.has(fromQuery)) {
    return fromQuery;
  }
  const segs = window.location.pathname.split('/').filter(Boolean);
  const first = normalizeClientUsername(segs[0] || '');
  if (!first || RESERVED_SLUGS.has(first) || first.startsWith('admin')) {
    return '';
  }
  return first;
}

export function resolveAdminSlugFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const q = new URLSearchParams(window.location.search);
  const fromQuery = normalizeClientUsername(q.get('u') || '').replace(/^admin/i, '');
  if (fromQuery) return fromQuery;

  const segs = window.location.pathname.split('/').filter(Boolean);
  const first = String(segs[0] || '').toLowerCase();
  if (first === 'admin' && segs[1]) {
    return normalizeClientUsername(segs[1]).replace(/^admin/i, '');
  }
  if (first.startsWith('admin') && first !== 'admin-panel') {
    return normalizeClientUsername(first.slice(5));
  }
  return '';
}
