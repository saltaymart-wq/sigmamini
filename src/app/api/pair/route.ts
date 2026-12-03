import { NextRequest, NextResponse } from 'next/server';
import {
  getBackendBaseUrl,
  normalizePhoneDigits,
} from '../../../lib/serverBackend';
import { listAllWorkerNodes, selectBestWorkerNode } from '@/lib/clusterScheduler';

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

  const candidates: string[] = [];
  const pushCandidate = (raw?: string | null) => {
    const clean = String(raw || '').trim().replace(/\/+$/, '');
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };

  try {
    const bestWorker = await selectBestWorkerNode();
    if (bestWorker?.base_url) pushCandidate(bestWorker.base_url);
  } catch {
    // Graceful fallback
  }
  try {
    const allWorkers = await listAllWorkerNodes();
    for (const w of allWorkers) {
      if (w.accepting_pairs && w.active_sessions < w.max_sessions) {
        pushCandidate(w.base_url);
      }
      if (candidates.length >= 4) break;
    }
  } catch {}
  pushCandidate(getBackendBaseUrl());

  const query = `/pair?number=${encodeURIComponent(cleanNumber)}${force ? '&force=true' : ''}${cleanRef ? `&refq=${encodeURIComponent(cleanRef)}` : ''}`;
  let lastErrorPayload: { status: number; body: Record<string, unknown> } | null = null;

  for (const baseUrl of candidates.slice(0, 4)) {
    const backendHost = new URL(baseUrl).host;
    const t0 = performance.now();
    try {
      const upstreamRes = await fetch(`${baseUrl}${query}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'SigmaMini-NextFrontend/1.0',
        },
        signal: AbortSignal.timeout(18000),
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

      if (isConflictConnected || upstreamRes.status === 400 || upstreamRes.status === 429) {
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
            status: upstreamRes.status,
            headers: { 'Cache-Control': 'no-store' },
          }
        );
      }

      lastErrorPayload = {
        status: upstreamRes.status >= 400 ? upstreamRes.status : 502,
        body: {
          success: false,
          number: cleanNumber,
          alreadyConnected: false,
          canForceRepair: false,
          statusCode: upstreamRes.status,
          error: upstreamErr,
          pingMs,
          backendHost,
        },
      };
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Backend pairing request timed out. Please retry.'
          : err instanceof Error
          ? err.message
          : 'Unable to reach SIGMA MINI backend.';

      lastErrorPayload = {
        status: 504,
        body: {
          success: false,
          number: cleanNumber,
          error: message,
          backendHost,
        },
      };
    }
  }

  return NextResponse.json(
    lastErrorPayload?.body || {
      success: false,
      number: cleanNumber,
      error: 'All SIGMA MINI workers failed to generate pairing code. Please retry.',
    },
    {
      status: lastErrorPayload?.status || 502,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
