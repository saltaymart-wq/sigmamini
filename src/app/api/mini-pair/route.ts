import { NextRequest } from 'next/server';
import { proxyToMainPortal } from '@/lib/mainPortalProxy';

export async function GET(req: NextRequest) {
  return proxyToMainPortal(req, '/api/mini-pair');
}

export async function POST(req: NextRequest) {
  return proxyToMainPortal(req, '/api/mini-pair');
}
