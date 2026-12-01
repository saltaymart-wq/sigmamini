import { NextRequest, NextResponse } from 'next/server';

export function middleware(req: NextRequest) {
  const res = NextResponse.next();

  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Support ?refq=mrsaqib, ?ref=mrsaqib, and malformed ?refq?=mrsaqib
  const rawSearch = req.nextUrl.search || '';
  const match = rawSearch.match(/[?&]refq?\??=([a-zA-Z0-9_-]{3,24})/i);
  const directParam = req.nextUrl.searchParams.get('refq') || req.nextUrl.searchParams.get('ref');
  const candidate = (directParam || match?.[1] || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

  if (candidate && candidate.length >= 3 && candidate.length <= 24) {
    res.cookies.set('sigma_ref', candidate, {
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
      sameSite: 'lax',
      httpOnly: false
    });
  }

  return res;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|api|favicon.ico).*)',
      has: [{ type: 'query', key: 'refq' }]
    },
    {
      source: '/((?!_next/static|_next/image|api|favicon.ico).*)',
      has: [{ type: 'query', key: 'ref' }]
    }
  ]
};
