import { NextRequest, NextResponse } from 'next/server';

const DEFAULT_MAIN_PORTAL_ORIGIN = 'https://www.mrsaqib.me';

function getMainPortalOrigin(): string {
  const raw = (process.env.MAIN_PORTAL_ORIGIN || DEFAULT_MAIN_PORTAL_ORIGIN)
    .trim()
    .replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // fallback below
  }
  return DEFAULT_MAIN_PORTAL_ORIGIN;
}

export async function proxyToMainPortal(
  req: NextRequest,
  upstreamPath: string
): Promise<NextResponse> {
  const origin = getMainPortalOrigin();
  const cleanPath = upstreamPath.startsWith('/') ? upstreamPath : `/${upstreamPath}`;
  const targetUrl = new URL(cleanPath, origin);
  targetUrl.search = req.nextUrl.search;

  const forwardHeaders = new Headers();
  const copyHeaderNames = ['content-type', 'x-forwarded-for', 'user-agent', 'accept'];
  for (const name of copyHeaderNames) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }

  let body: BodyInit | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = await req.arrayBuffer();
  }

  try {
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: req.method,
      headers: forwardHeaders,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(25000)
    });

    const respHeaders = new Headers();
    const ct = upstreamRes.headers.get('content-type');
    if (ct) respHeaders.set('content-type', ct);
    const cc = upstreamRes.headers.get('cache-control');
    if (cc) respHeaders.set('cache-control', cc);

    const payload = await upstreamRes.arrayBuffer();
    return new NextResponse(payload, {
      status: upstreamRes.status,
      headers: respHeaders
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Upstream portal request failed.'
      },
      { status: 502 }
    );
  }
}
