const DEFAULT_API_ORIGIN = 'https://sigmamini-production.up.railway.app';

const RESERVED_SLUGS = new Set([
  'admin', 'admin-panel', 'mradmin', 'api', 'create', 'login', 'signup', 'register',
  'dashboard', 'pair', 'pool', 'health', 'ping', 'static', 'assets', '_next',
  'public', 'robots', 'sitemap', 'favicon', 'icon', 'about', 'faq', 'whatsapp-bot',
  'og-image', 'og-imagepng', 'bot', 'mini', 'referral', 'giveaway', 'press', 'r'
]);

function normalizeApiOrigin(raw) {
  const s = String(raw || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(s) ? s : DEFAULT_API_ORIGIN;
}

async function fetchStaticHtml(env, request, assetPath) {
  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return new Response('Static assets binding missing', { status: 500 });
  }
  const url = new URL(request.url);
  url.pathname = assetPath;
  url.search = '';
  let res = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }));

  // Follow internal html_handling redirects (e.g. .html -> clean path) inside Worker instead of leaking 307/308
  for (let i = 0; i < 2 && (res.status === 307 || res.status === 308); i++) {
    const loc = res.headers.get('location');
    if (!loc) break;
    const nextUrl = new URL(loc, url);
    if (nextUrl.origin !== url.origin) break;
    res = await env.ASSETS.fetch(new Request(nextUrl.toString(), { method: 'GET', headers: request.headers }));
  }

  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set(
    'Cache-Control',
    assetPath.startsWith('/404')
      ? 'public, max-age=60, s-maxage=300'
      : 'public, max-age=120, s-maxage=600, stale-while-revalidate=86400'
  );
  return new Response(res.body, { status: res.status, headers });
}

async function proxyApiRequest(request, env, pathnameOverride = null) {
  const origin = normalizeApiOrigin(env?.API_ORIGIN);
  const reqUrl = new URL(request.url);
  const targetPath = pathnameOverride || reqUrl.pathname;
  const targetUrl = `${origin}${targetPath}${reqUrl.search}`;

  const fwdHeaders = new Headers(request.headers);
  fwdHeaders.delete('host');
  fwdHeaders.delete('cf-connecting-ip');
  fwdHeaders.delete('cf-ray');
  fwdHeaders.delete('cf-visitor');
  const reqOrigin = reqUrl.origin;
  if (!fwdHeaders.has('origin')) {
    fwdHeaders.set('origin', reqOrigin);
  }

  const init = {
    method: request.method,
    headers: fwdHeaders,
    redirect: 'manual'
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
  }

  const upstream = await fetch(targetUrl, init);
  const respHeaders = new Headers(upstream.headers);
  respHeaders.set('Access-Control-Allow-Origin', reqOrigin);
  respHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  respHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-master-key, x-cluster-secret');
  respHeaders.append('Vary', 'Origin');

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Proxy /api/* and /health directly to Railway Next.js API backend
    if (pathname.startsWith('/api/')) {
      return proxyApiRequest(request, env);
    }
    if (pathname === '/health') {
      return proxyApiRequest(request, env, '/api/health');
    }

    // 2. Serve matching static assets / exported Next HTML first
    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const directAsset = await env.ASSETS.fetch(request);
      if (directAsset.status !== 404) {
        return directAsset;
      }
    }

    // 3. Dynamic SPA shell rewrites matching vercel.json (clean paths avoid 307 auto-trailing-slash hops)
    if (/^\/admin\/[a-zA-Z0-9_-]{3,24}\/?$/i.test(pathname) || /^\/admin[a-zA-Z0-9_-]{3,24}\/?$/i.test(pathname)) {
      return fetchStaticHtml(env, request, '/admin-panel');
    }

    if (/^\/r\/[a-zA-Z0-9_-]{3,24}\/?$/i.test(pathname)) {
      return fetchStaticHtml(env, request, '/r');
    }

    const singleSeg = pathname.match(/^\/([a-zA-Z0-9_-]{3,24})\/?$/);
    if (singleSeg && !RESERVED_SLUGS.has(singleSeg[1].toLowerCase())) {
      return fetchStaticHtml(env, request, '/bot');
    }

    return fetchStaticHtml(env, request, '/404');
  }
};
