import { NextRequest, NextResponse } from 'next/server';
import { authorizeMasterAdmin } from '@/lib/masterAdminAuth';
import {
  getConfiguredEnvWorkerUrls,
  getConfiguredMainNodes,
  listAllWorkerNodes
} from '@/lib/clusterScheduler';
import { fetchWithClusterSecretFallback, getEffectiveClusterSecret } from '@/lib/security';
import { cleanWhatsAppDigits } from '@/lib/countryCodes';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

type PingMode = 'single' | 'server' | 'mini_all' | 'main_all' | 'all_clusters';

interface NodeTarget {
  cluster: 'mini' | 'main';
  nodeId: string;
  baseUrl: string;
}

interface PingResultItem {
  ok: boolean;
  found?: boolean;
  cluster: 'mini' | 'main';
  nodeId: string;
  engine?: string;
  fromDigits: string;
  toDigits: string;
  iqMs?: number;
  sendMs?: number;
  ramMb?: number;
  quoteIncluded?: boolean;
  error?: string;
}

function canonicalUrl(rawUrl: string): string {
  let clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/^http:\/\/[^/]*\.herokuapp\.com$/i.test(clean)) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

function deriveSlug(baseUrl: string, id?: string): string {
  if (id && !id.startsWith('unidentified-') && !id.startsWith('w-')) return id.slice(0, 48);
  try {
    return new URL(baseUrl).hostname.split('.')[0].slice(0, 48);
  } catch {
    return baseUrl.slice(0, 48);
  }
}

async function getAllowedNodes(): Promise<{
  all: NodeTarget[];
  mini: NodeTarget[];
  main: NodeTarget[];
  byUrl: Map<string, NodeTarget>;
}> {
  const dbWorkers = await listAllWorkerNodes().catch(() => []);
  const envMini = getConfiguredEnvWorkerUrls();
  const mainUrls = getConfiguredMainNodes();

  const byUrl = new Map<string, NodeTarget>();
  const mini: NodeTarget[] = [];
  const main: NodeTarget[] = [];

  for (const w of dbWorkers) {
    const u = canonicalUrl(w.base_url);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'mini', nodeId: deriveSlug(u, w.id), baseUrl: u };
    byUrl.set(u, item);
    mini.push(item);
  }

  for (const raw of envMini) {
    const u = canonicalUrl(raw);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'mini', nodeId: deriveSlug(u), baseUrl: u };
    byUrl.set(u, item);
    mini.push(item);
  }

  for (const raw of mainUrls) {
    const u = canonicalUrl(raw);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'main', nodeId: deriveSlug(u), baseUrl: u };
    byUrl.set(u, item);
    main.push(item);
  }

  return { all: [...mini, ...main], mini, main, byUrl };
}

async function postClusterPingAction(
  baseUrl: string,
  payload: Record<string, unknown>,
  timeoutMs = 15000
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetchWithClusterSecretFallback(`${baseUrl}/api/cluster-action`, (secret) => ({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cluster-secret': secret
      },
      body: JSON.stringify({
        action: 'send_ping_from_session',
        secret,
        fromNode: 'master-portal',
        payload,
        timestamp: Date.now()
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store'
    }));

    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return json;
  } catch {
    return null;
  }
}

async function fetchConnectedPhonesFromNode(baseUrl: string, timeoutMs = 9000): Promise<string[]> {
  try {
    const res = await fetchWithClusterSecretFallback(`${baseUrl}/api/sessions?memOnly=1`, (secret) => ({
      method: 'GET',
      headers: { 'x-cluster-secret': secret },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store'
    }));
    if (!res.ok) return [];
    const json = (await res.json().catch(() => null)) as {
      memSessions?: Array<{ userId?: string; id?: string; phone?: string; connected?: boolean; status?: string }>;
    } | null;
    if (!json || !Array.isArray(json.memSessions)) return [];

    const out = new Set<string>();
    for (const s of json.memSessions) {
      const isLive =
        s?.connected === true ||
        String(s?.status || '').toLowerCase() === 'connected';
      if (!isLive) continue;
      const digits = cleanWhatsAppDigits(s.userId || s.phone || s.id || '');
      if (digits.length >= 7 && digits.length <= 15) {
        out.add(digits);
      }
    }
    return Array.from(out);
  } catch {
    return [];
  }
}

async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const settled = await Promise.all(chunk.map(fn));
    results.push(...settled);
  }
  return results;
}

async function dispatchAllSessionsOnNode(
  node: NodeTarget,
  toDigits: string,
  customMessage: string,
  hintedPhones: string[] = []
): Promise<PingResultItem[]> {
  // 1. Try native `allSessions: true` on updated worker nodes
  const nativeRes = await postClusterPingAction(
    node.baseUrl,
    { allSessions: true, toDigits, customMessage },
    18000
  );

  if (nativeRes && nativeRes.broadcast === true && Array.isArray(nativeRes.results)) {
    return (nativeRes.results as Array<Record<string, unknown>>).map((r) => ({
      ok: Boolean(r.ok),
      found: true,
      cluster: node.cluster,
      nodeId: String(r.nodeId || node.nodeId),
      engine: String(r.engine || (node.cluster === 'mini' ? 'SIGMA MINI BOT' : 'MR SAQIB MD')),
      fromDigits: String(r.fromDigits || ''),
      toDigits,
      iqMs: typeof r.iqMs === 'number' ? r.iqMs : undefined,
      sendMs: typeof r.sendMs === 'number' ? r.sendMs : undefined,
      ramMb: typeof r.ramMb === 'number' ? r.ramMb : undefined,
      quoteIncluded: Boolean(r.quoteIncluded),
      error: r.error ? String(r.error) : undefined
    }));
  }

  // 2. Backwards-compatible fallback for older worker nodes: inspect active sessions & fire individually
  const discovered = await fetchConnectedPhonesFromNode(node.baseUrl, 9000);
  const phones = Array.from(
    new Set([
      ...discovered,
      ...hintedPhones.map((p) => cleanWhatsAppDigits(p)).filter((p) => p.length >= 7 && p.length <= 15)
    ])
  );

  if (phones.length === 0) {
    return [];
  }

  return runInBatches(phones, 4, async (fromDigits) => {
    const res = await postClusterPingAction(
      node.baseUrl,
      { fromDigits, toDigits, customMessage },
      14000
    );
    if (!res || !res.found) {
      return {
        ok: false,
        found: false,
        cluster: node.cluster,
        nodeId: node.nodeId,
        fromDigits,
        toDigits,
        error: res?.error ? String(res.error) : 'Session not active on node'
      };
    }
    return {
      ok: Boolean(res.ok),
      found: true,
      cluster: node.cluster,
      nodeId: String(res.nodeId || node.nodeId),
      engine: String(res.engine || (node.cluster === 'mini' ? 'SIGMA MINI BOT' : 'MR SAQIB MD')),
      fromDigits,
      toDigits,
      iqMs: typeof res.iqMs === 'number' ? res.iqMs : undefined,
      sendMs: typeof res.sendMs === 'number' ? res.sendMs : undefined,
      ramMb: typeof res.ramMb === 'number' ? res.ramMb : undefined,
      quoteIncluded: Boolean(res.quoteIncluded),
      error: res.error ? String(res.error) : undefined
    };
  });
}

function parseTargetNumbers(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw.map((v) => String(v || ''))
    : String(raw || '').split(/[\s,;\n]+/);
  const unique = new Set<string>();
  for (const token of arr) {
    const clean = cleanWhatsAppDigits(token);
    if (clean.length >= 7 && clean.length <= 15) {
      unique.add(clean);
    }
  }
  return Array.from(unique).slice(0, 15);
}

export async function POST(req: NextRequest) {
  const auth = await authorizeMasterAdmin(req);
  if (auth.rateLimited) {
    return NextResponse.json(
      { success: false, error: `Rate limited. Retry in ${auth.resetInSec || 60}s.` },
      { status: 429 }
    );
  }
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Master Admin access required.' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const rawMode = String(body.mode || 'single').toLowerCase().trim();
    const mode: PingMode =
      rawMode === 'server' || rawMode === 'mini_all' || rawMode === 'main_all' || rawMode === 'all_clusters'
        ? rawMode
        : 'single';

    const toList = parseTargetNumbers(body.toNumbers || body.toDigits || body.to);
    if (toList.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Valid target WhatsApp number(s) with country code required (7-15 digits).' },
        { status: 400 }
      );
    }

    const customMessage = String(body.customMessage || body.quote || body.message || '').trim().slice(0, 1000);
    const pool = await getAllowedNodes();

    // Verify cluster secret helper initialized
    void getEffectiveClusterSecret();

    const results: PingResultItem[] = [];
    let serversChecked = 0;

    if (mode === 'single') {
      const fromDigits = cleanWhatsAppDigits(String(body.fromPhone || body.fromDigits || body.from || ''));
      if (fromDigits.length < 7 || fromDigits.length > 15) {
        return NextResponse.json(
          { success: false, error: 'Valid sender paired number is required for Single Session mode.' },
          { status: 400 }
        );
      }

      const requestedUrl = canonicalUrl(String(body.nodeUrl || ''));
      const preferredNode = requestedUrl ? pool.byUrl.get(requestedUrl) : undefined;
      if (requestedUrl && !preferredNode) {
        return NextResponse.json({ success: false, error: 'Invalid or unknown cluster nodeUrl.' }, { status: 403 });
      }

      for (const toDigits of toList) {
        let matched: PingResultItem | null = null;

        if (preferredNode) {
          serversChecked++;
          const res = await postClusterPingAction(
            preferredNode.baseUrl,
            { fromDigits, toDigits, customMessage },
            15000
          );
          if (res?.found) {
            matched = {
              ok: Boolean(res.ok),
              found: true,
              cluster: preferredNode.cluster,
              nodeId: String(res.nodeId || preferredNode.nodeId),
              engine: String(res.engine || ''),
              fromDigits,
              toDigits,
              iqMs: typeof res.iqMs === 'number' ? res.iqMs : undefined,
              sendMs: typeof res.sendMs === 'number' ? res.sendMs : undefined,
              ramMb: typeof res.ramMb === 'number' ? res.ramMb : undefined,
              quoteIncluded: Boolean(res.quoteIncluded),
              error: res.error ? String(res.error) : undefined
            };
          }
        }

        if (!matched) {
          const searchOrder = preferredNode
            ? pool.all.filter((n) => n.baseUrl !== preferredNode.baseUrl)
            : pool.all;

          for (let i = 0; i < searchOrder.length; i += 25) {
            const batch = searchOrder.slice(i, i + 25);
            serversChecked += batch.length;
            const hit = await Promise.any(
              batch.map(async (n): Promise<PingResultItem> => {
                const res = await postClusterPingAction(n.baseUrl, { fromDigits, toDigits, customMessage }, 12000);
                if (!res || !res.found) throw new Error('not_found');
                return {
                  ok: Boolean(res.ok),
                  found: true,
                  cluster: n.cluster,
                  nodeId: String(res.nodeId || n.nodeId),
                  engine: String(res.engine || ''),
                  fromDigits,
                  toDigits,
                  iqMs: typeof res.iqMs === 'number' ? res.iqMs : undefined,
                  sendMs: typeof res.sendMs === 'number' ? res.sendMs : undefined,
                  ramMb: typeof res.ramMb === 'number' ? res.ramMb : undefined,
                  quoteIncluded: Boolean(res.quoteIncluded),
                  error: res.error ? String(res.error) : undefined
                };
              })
            ).catch(() => null);

            if (hit) {
              matched = hit;
              break;
            }
          }
        }

        if (matched) {
          results.push(matched);
        } else {
          results.push({
            ok: false,
            found: false,
            cluster: 'mini',
            nodeId: 'cluster-scan',
            fromDigits,
            toDigits,
            error: `Paired session +${fromDigits} not found active on checked servers.`
          });
        }
      }
    } else if (mode === 'server') {
      const requestedUrl = canonicalUrl(String(body.nodeUrl || ''));
      const targetNode = requestedUrl ? pool.byUrl.get(requestedUrl) : undefined;
      if (!targetNode) {
        return NextResponse.json(
          { success: false, error: 'Please select a valid Mini or Main server node.' },
          { status: 400 }
        );
      }
      serversChecked = 1;
      const hintedPhones = Array.isArray(body.sessionPhones) ? (body.sessionPhones as string[]) : [];

      for (const toDigits of toList) {
        const nodeResults = await dispatchAllSessionsOnNode(targetNode, toDigits, customMessage, hintedPhones);
        if (nodeResults.length === 0) {
          results.push({
            ok: false,
            found: false,
            cluster: targetNode.cluster,
            nodeId: targetNode.nodeId,
            fromDigits: '-',
            toDigits,
            error: `No active connected sessions found on ${targetNode.nodeId}.`
          });
        } else {
          results.push(...nodeResults);
        }
      }
    } else {
      const scopeNodes =
        mode === 'mini_all' ? pool.mini : mode === 'main_all' ? pool.main : pool.all;
      serversChecked = scopeNodes.length;
      const startedAt = Date.now();

      for (const toDigits of toList) {
        for (let i = 0; i < scopeNodes.length; i += 14) {
          if (Date.now() - startedAt > 48000) break;
          const batch = scopeNodes.slice(i, i + 14);
          const chunkResults = await Promise.all(
            batch.map((node) => dispatchAllSessionsOnNode(node, toDigits, customMessage))
          );
          for (const arr of chunkResults) {
            if (arr.length > 0) results.push(...arr);
          }
        }
      }
    }

    const sentCount = results.filter((r) => r.ok).length;
    const failedCount = results.filter((r) => !r.ok).length;

    return NextResponse.json({
      success: true,
      mode,
      serversChecked,
      targetsCount: toList.length,
      sentCount,
      failedCount,
      results
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Ping dispatch failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
