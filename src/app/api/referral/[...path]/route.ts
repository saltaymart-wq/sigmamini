import { NextRequest } from 'next/server';
import { proxyToMainPortal } from '@/lib/mainPortalProxy';

type RouteContext = {
  params: Promise<{ path?: string[] }>;
};

async function handleProxy(req: NextRequest, context: RouteContext) {
  const { path = [] } = await context.params;
  const subPath = path.map((seg) => encodeURIComponent(seg)).join('/');
  return proxyToMainPortal(req, `/api/referral/${subPath}`);
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleProxy(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  return handleProxy(req, context);
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleProxy(req, context);
}
