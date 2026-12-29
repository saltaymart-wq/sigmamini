import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_EXACT_ORIGINS = new Set([
  'https://www.botmd.site',
  'https://botmd.site',
  'https://www.botme.site',
  'https://botme.site',
  'https://sigmamini.vercel.app',
  'http://localhost:3000',
  'http://localhost:3005',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3005'
]);

const RAILWAY_PUBLIC_ORIGIN = process.env.RAILWAY_PUBLIC_DOMAIN
  ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`
  : '';

const EXTRA_ORIGINS = new Set(
  [
    ...(process.env.CORS_ALLOWED_ORIGINS || '').split(','),
    RAILWAY_PUBLIC_ORIGIN
  ]
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

function resolveAllowedOrigin(origin: string | null): string {
  if (!origin) return '';
  const normalized = origin.trim().replace(/\/+$/, '');
  if (ALLOWED_EXACT_ORIGINS.has(normalized) || EXTRA_ORIGINS.has(normalized)) {
    return normalized;
  }
  if (/^https:\/\/sigmamini(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized)) {
    return normalized;
  }
  if (/^https:\/\/[a-z0-9-]+\.pages\.dev$/i.test(normalized)) {
    return normalized;
  }
  if (/^https:\/\/(?:sigmamini|botmd|botme|saqib)[a-z0-9-]*\.[a-z0-9-]+\.workers\.dev$/i.test(normalized)) {
    return normalized;
  }
  return '';
}

function applyCorsHeaders(headers: Headers, allowedOrigin: string): void {
  if (!allowedOrigin) return;
  headers.set('Access-Control-Allow-Origin', allowedOrigin);
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-master-key, x-cluster-secret'
  );
  headers.set('Access-Control-Max-Age', '86400');
  headers.append('Vary', 'Origin');
}

export function middleware(req: NextRequest) {
  const allowedOrigin = resolveAllowedOrigin(req.headers.get('origin'));

  if (req.method === 'OPTIONS') {
    const preflightHeaders = new Headers();
    applyCorsHeaders(preflightHeaders, allowedOrigin);
    return new NextResponse(null, {
      status: 204,
      headers: preflightHeaders
    });
  }

  const res = NextResponse.next();
  applyCorsHeaders(res.headers, allowedOrigin);
  return res;
}

export const config = {
  matcher: ['/api/:path*']
};
