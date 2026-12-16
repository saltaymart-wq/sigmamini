import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      status: 'ok',
      service: 'sigmamini-portal-api',
      runtime: 'nextjs-node',
      timestamp: new Date().toISOString()
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0'
      }
    }
  );
}
