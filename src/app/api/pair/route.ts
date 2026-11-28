import { NextRequest, NextResponse } from 'next/server';
import {
  getBackendBaseUrl,
  normalizePhoneDigits,
} from '../../../lib/serverBackend';
import { selectBestWorkerNode } from '@/lib/clusterScheduler';

export const dynamic = 'force-dynamic';
export const maxDuration = 25;

interface UpstreamPairResponse {
  success?: boolean;
  number?: string;
  pairingCode?: string;
  code?: string;
  instructions?: string;
  error?: string;
  message?: string;
}

/**
 * Proxies WhatsApp 8-digit pairing requests safely across the multi-worker cluster (/pair).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawNumber = searchParams.get('number') || searchParams.get('phone') || '';
  const forceParam = (searchParams.get('force') || '').toLowerCase();
  const force = forceParam === '1' || forceParam === 'true';
  const rawRef =
    searchParams.get('refq') ||
    searchParams.get('ref') ||
    request.cookies.get('sigma_ref')?.value ||
    '';
  const cleanRef = rawRef.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

  const cleanNumber = normalizePhoneDigits(rawNumber);
  if (!cleanNumber || cleanNumber.length < 10 || cleanNumber.length > 15) {
    return NextResponse.json(
      {
        success: false,
        number: cleanNumber,
        error: 'Enter a valid WhatsApp number with country code (e.g. 923001234567).',
      },
      {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  let baseUrl = getBackendBaseUrl();
  try {
    const bestWorker = await selectBestWorkerNode();
    if (bestWorker?.base_url) {
      baseUrl = bestWorker.base_url.replace(/\/+$/, '');
    }
  } catch {
    // Graceful fallback to configured SIGMA_BACKEND_URL
  }

  const backendHost = new URL(baseUrl).host;
  const query = `/pair?number=${encodeURIComponent(cleanNumber)}${force ? '&force=true' : ''}${cleanRef ? `&refq=${encodeURIComponent(cleanRef)}` : ''}`;
  const t0 = performance.now();

  try {
    const upstreamRes = await fetch(`${baseUrl}${query}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SigmaMini-NextFrontend/1.0',
      },
      signal: AbortSignal.timeout(22000),
    });

    const pingMs = Math.max(1, Math.round(performance.now() - t0));
    const data = (await upstreamRes.json().catch(() => null)) as UpstreamPairResponse | null;
    const pairingCode = data?.pairingCode || data?.code || undefined;
    const isConflictConnected = upstreamRes.status === 409;

    if (upstreamRes.ok && data?.success && pairingCode) {
      return NextResponse.json(
        {
          success: true,
          number: String(data.number || cleanNumber),
          pairingCode: String(pairingCode),
          instructions:
            data.instructions ||
            'Enter this 8-digit code in WhatsApp > Linked Devices > Link with phone number',
          pingMs,
          backendHost,
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const upstreamErr =
      data?.error ||
      data?.message ||
      `Backend returned HTTP ${upstreamRes.status}`;

    return NextResponse.json(
      {
        success: false,
        number: cleanNumber,
        alreadyConnected: isConflictConnected,
        canForceRepair: isConflictConnected,
        statusCode: upstreamRes.status,
        error: upstreamErr,
        pingMs,
        backendHost,
      },
      {
        status: upstreamRes.status >= 400 ? upstreamRes.status : 502,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'TimeoutError'
        ? 'Backend pairing request timed out. Please retry.'
        : err instanceof Error
        ? err.message
        : 'Unable to reach SIGMA MINI backend.';

    return NextResponse.json(
      {
        success: false,
        number: cleanNumber,
        error: message,
        backendHost,
      },
      {
        status: 504,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
