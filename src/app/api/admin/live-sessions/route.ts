import { NextRequest, NextResponse } from 'next/server';
import { authorizeMasterAdmin } from '@/lib/masterAdminAuth';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { decryptPhone } from '@/lib/cryptoPhone';
import {
  getConfiguredEnvWorkerUrls,
  getConfiguredMainNodes,
  WorkerNodeRecord
} from '@/lib/clusterScheduler';
import { fetchWithClusterSecretFallback } from '@/lib/security';
import {
  cleanWhatsAppDigits,
  detectCountryFromPhone,
  formatPhoneE164
} from '@/lib/countryCodes';
import {
  aggregateClusterTelemetry,
  PairedSessionNumberItem,
  ServerSessionGroup,
  SessionConnStatus,
  statusPriority
} from '@/lib/liveSessionsAggregator';

export const maxDuration = 25;
export const dynamic = 'force-dynamic';

const liveSessionsCache = new Map<string, { ts: number; payload: Record<string, unknown> }>();

function canonicalWorkerUrl(rawUrl: string): string {
  let clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/^http:\/\/[^/]*\.herokuapp\.com$/i.test(clean)) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

function urlHostKey(rawUrl: string): string {
  try {
    return new URL(canonicalWorkerUrl(rawUrl)).hostname.toLowerCase();
  } catch {
    return canonicalWorkerUrl(rawUrl).toLowerCase();
  }
}

function deriveSlug(baseUrl: string, reported?: unknown): string {
  const cleanReported = String(reported || '').trim();
  if (cleanReported && !cleanReported.startsWith('unidentified-') && !cleanReported.startsWith('w-')) {
    return cleanReported.slice(0, 48);
  }
  const host = urlHostKey(baseUrl);
  return host.split('.')[0].slice(0, 48) || cleanReported || baseUrl;
}

async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const settled = await Promise.all(batch.map(worker));
    results.push(...settled);
  }
  return results;
}

async function fetchAllSupabaseRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  const PAGE = 1000;
  for (let from = 0; from < 20000; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error || !Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE) break;
  }
  return all;
}

async function fetchMainSessionsOnce(cleanUrl: string): Promise<{
  ok: boolean;
  status?: number;
  json?: Record<string, unknown>;
  error?: string;
}> {
  try {
    const res = await fetchWithClusterSecretFallback(
      `${cleanUrl}/api/sessions?memOnly=1`,
      (secret) => ({
        method: 'GET',
        headers: { 'x-cluster-secret': secret },
        signal: AbortSignal.timeout(20000),
        cache: 'no-store'
      })
    );
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as Record<string, unknown>;
    if (!json || typeof json !== 'object' || !Array.isArray(json.memSessions)) {
      return { ok: false, error: 'Malformed sessions payload' };
    }
    return { ok: true, json };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Timeout / Unreachable'
    };
  }
}

async function probeMainNode(baseUrl: string): Promise<ServerSessionGroup> {
  const cleanUrl = canonicalWorkerUrl(baseUrl);
  let attempt = await fetchMainSessionsOnce(cleanUrl);
  if (!attempt.ok && attempt.status !== 404 && attempt.status !== 401) {
    attempt = await fetchMainSessionsOnce(cleanUrl);
  }

  if (!attempt.ok || !attempt.json) {
    // Fallback to /health so even if /api/sessions timed out, online & active count stay accurate
    try {
      const hr = await fetch(`${cleanUrl}/health`, {
        signal: AbortSignal.timeout(8000),
        cache: 'no-store'
      });
      if (hr.ok) {
        const h = await hr.json().catch(() => null);
        const hActive = typeof h?.activeSessions === 'number' ? h.activeSessions : 0;
        return {
          cluster: 'main',
          nodeId: deriveSlug(cleanUrl, h?.node),
          baseUrl: cleanUrl,
          online: true,
          supportsFullList: false,
          liveActiveCount: hActive,
          connectingCount: 0,
          pairedCount: Math.max(hActive, Number(h?.pairedSessions || 0)),
          maxSlots: Number(h?.maxSessions) || 25,
          ramMb: Number(h?.memoryUsageMb) || 0,
          error: attempt.error || 'Sessions list timed out (health OK)',
          numbers: []
        };
      }
    } catch {
      // ignore health fallback error
    }

    return {
      cluster: 'main',
      nodeId: deriveSlug(cleanUrl),
      baseUrl: cleanUrl,
      online: false,
      supportsFullList: true,
      liveActiveCount: 0,
      connectingCount: 0,
      pairedCount: 0,
      maxSlots: 25,
      ramMb: 0,
      error: attempt.error || 'Unreachable',
      numbers: []
    };
  }

  const json = attempt.json;
  const rawMem = json.memSessions as Array<Record<string, unknown>>;
  const nodeId = deriveSlug(cleanUrl, json.currentNode);

  const byPhone = new Map<string, PairedSessionNumberItem>();
  for (const m of rawMem) {
    const digits = cleanWhatsAppDigits(m?.phone) || cleanWhatsAppDigits(m?.id);
    if (!digits) continue;
    const status: SessionConnStatus = m?.connected
      ? 'connected'
      : m?.isInit
      ? 'connecting'
      : 'offline';

    const prev = byPhone.get(digits);
    if (!prev || statusPriority(status) > statusPriority(prev.status)) {
      byPhone.set(digits, {
        phone: digits,
        formattedPhone: formatPhoneE164(digits),
        name: String(m?.name || prev?.name || '').trim(),
        status,
        cluster: 'main',
        nodeId,
        source: 'live',
        country: detectCountryFromPhone(digits)
      });
    }
  }

  const numbers = Array.from(byPhone.values()).sort(
    (a, b) => statusPriority(b.status) - statusPriority(a.status) || a.phone.localeCompare(b.phone)
  );
  const liveActiveCount = numbers.filter((n) => n.status === 'connected').length;
  const connectingCount = numbers.filter((n) => n.status === 'connecting').length;

  return {
    cluster: 'main',
    nodeId,
    baseUrl: cleanUrl,
    online: true,
    supportsFullList: true,
    liveActiveCount,
    connectingCount,
    pairedCount: numbers.length,
    maxSlots: Number(json.maxSessions) || 25,
    ramMb: Number(json.memoryUsageMb) || 0,
    numbers
  };
}

interface MiniDbBotMeta {
  phone: string;
  dbStatus: string;
  workerNodeId: string;
  creatorUsername?: string;
  botName?: string;
}

async function probeMiniNodeOnce(
  baseUrl: string,
  timeoutMs: number
): Promise<{ ok: true; kind: 'sessions'; json: Record<string, unknown> } | { ok: true; kind: 'health'; json: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const res = await fetchWithClusterSecretFallback(
      `${baseUrl}/api/sessions`,
      (secret) => ({
        method: 'GET',
        headers: { 'x-cluster-secret': secret },
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store'
      })
    );
    if (res.ok) {
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (json && Array.isArray(json.memSessions)) {
        return { ok: true, kind: 'sessions', json };
      }
    }
    if (res.status === 404) {
      const hr = await fetch(`${baseUrl}/health`, {
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store'
      });
      if (hr.ok) {
        const hj = (await hr.json().catch(() => null)) as Record<string, unknown> | null;
        if (hj && typeof hj === 'object') {
          return { ok: true, kind: 'health', json: hj };
        }
      }
      return { ok: false, error: hr.ok ? 'Invalid /health payload' : `HTTP ${hr.status}` };
    }
    return { ok: false, error: `HTTP ${res.status}` };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Timeout / Unreachable' };
  }
}

async function probeMiniNode(
  worker: WorkerNodeRecord,
  dbBotsForWorker: MiniDbBotMeta[],
  creatorByPhone: Map<string, { creatorUsername?: string; botName?: string }>
): Promise<ServerSessionGroup> {
  const baseUrl = canonicalWorkerUrl(worker.base_url);
  const fallbackNodeId = deriveSlug(baseUrl, worker.id);

  const byPhone = new Map<string, PairedSessionNumberItem>();
  let online = false;
  let supportsFullList = false;
  let ramMb = Number(worker.ram_mb || 0);
  let maxSlots = Number(worker.max_sessions || 40);
  let nodeId = fallbackNodeId;
  let reportedActiveCount = 0;
  let errMsg: string | undefined;

  let probe = await probeMiniNodeOnce(baseUrl, 4500);

  if (probe.ok && probe.kind === 'sessions') {
    const json = probe.json;
    online = true;
    supportsFullList = true;
    nodeId = deriveSlug(baseUrl, json.workerId || json.currentNode || worker.id);
    ramMb = Number(json.ramUsageMb ?? ramMb) || 0;
    maxSlots = Number(json.maxSessions ?? maxSlots) || 40;
    reportedActiveCount = Number(json.activeCount ?? 0) || 0;

    for (const m of json.memSessions as Array<Record<string, unknown>>) {
      const digits = cleanWhatsAppDigits(m?.digits || m?.phone || m?.id);
      if (!digits) continue;
      const status: SessionConnStatus = m?.connected
        ? 'connected'
        : m?.isInit
        ? 'connecting'
        : 'offline';
      const meta = creatorByPhone.get(digits);
      const prev = byPhone.get(digits);
      if (!prev || statusPriority(status) > statusPriority(prev.status)) {
        byPhone.set(digits, {
          phone: digits,
          formattedPhone: formatPhoneE164(digits),
          name: String(m?.name || prev?.name || '').trim(),
          status,
          cluster: 'mini',
          nodeId,
          creatorUsername: String(m?.username || meta?.creatorUsername || '').trim() || undefined,
          botName: String(m?.botName || meta?.botName || '').trim() || undefined,
          source: 'live',
          country: detectCountryFromPhone(digits)
        });
      }
    }
  } else if (probe.ok && probe.kind === 'health') {
    const h = probe.json;
    online = true;
    nodeId = deriveSlug(baseUrl, h.workerId || worker.id);
    ramMb = Number(h.ramUsageMb ?? ramMb) || 0;
    maxSlots = Number(h.maxSessions ?? maxSlots) || 40;
    reportedActiveCount = Number(h.activeSessions ?? 0) || 0;

    if (dbBotsForWorker.length > 0 && reportedActiveCount > 0) {
      const allDbPhones = dbBotsForWorker.map((b) => b.phone);
      const statusMap = new Map<string, { isConnected?: boolean; isConnecting?: boolean }>();

      for (let i = 0; i < allDbPhones.length; i += 60) {
        const slice = allDbPhones.slice(i, i + 60);
        const checkRes = await fetchWithClusterSecretFallback(
          `${baseUrl}/internal/check-sessions`,
          (secret) => ({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cluster-secret': secret
            },
            body: JSON.stringify({ secret, phones: slice }),
            signal: AbortSignal.timeout(7000),
            cache: 'no-store'
          })
        ).catch(() => null);

        if (checkRes?.ok) {
          const checkJson = await checkRes.json().catch(() => null);
          const statuses = (checkJson?.statuses || {}) as Record<
            string,
            { isConnected?: boolean; isConnecting?: boolean }
          >;
          for (const [k, v] of Object.entries(statuses)) {
            statusMap.set(k, v);
          }
        }
      }

      for (const b of dbBotsForWorker) {
        const st = statusMap.get(b.phone);
        const status: SessionConnStatus = st?.isConnected
          ? 'connected'
          : st?.isConnecting
          ? 'connecting'
          : 'offline';
        if (status !== 'offline') {
          byPhone.set(b.phone, {
            phone: b.phone,
            formattedPhone: formatPhoneE164(b.phone),
            name: b.botName || '',
            status,
            cluster: 'mini',
            nodeId,
            creatorUsername: b.creatorUsername,
            botName: b.botName,
            source: 'live',
            country: detectCountryFromPhone(b.phone)
          });
        }
      }
    }
  } else if (!probe.ok) {
    errMsg = probe.error;
  }

  // Only enrich creator metadata onto already-verified live numbers; do not inflate stale DB counts when worker is online
  for (const b of dbBotsForWorker) {
    if (byPhone.has(b.phone)) {
      const existing = byPhone.get(b.phone)!;
      if (!existing.creatorUsername && b.creatorUsername) existing.creatorUsername = b.creatorUsername;
      if (!existing.botName && b.botName) existing.botName = b.botName;
    } else if (!online && b.dbStatus === 'connected') {
      byPhone.set(b.phone, {
        phone: b.phone,
        formattedPhone: formatPhoneE164(b.phone),
        name: b.botName || '',
        status: 'offline',
        cluster: 'mini',
        nodeId,
        creatorUsername: b.creatorUsername,
        botName: b.botName,
        source: 'supabase',
        country: detectCountryFromPhone(b.phone)
      });
    }
  }

  const numbers = Array.from(byPhone.values()).sort(
    (a, b) => statusPriority(b.status) - statusPriority(a.status) || a.phone.localeCompare(b.phone)
  );
  const countedLive = numbers.filter((n) => n.status === 'connected').length;
  const connectingCount = numbers.filter((n) => n.status === 'connecting').length;

  return {
    cluster: 'mini',
    nodeId,
    baseUrl,
    online,
    supportsFullList,
    liveActiveCount: supportsFullList ? countedLive : Math.max(countedLive, reportedActiveCount),
    connectingCount,
    pairedCount: Math.max(numbers.length, supportsFullList ? numbers.length : reportedActiveCount),
    maxSlots,
    ramMb,
    error: errMsg,
    numbers
  };
}

export async function GET(req: NextRequest) {
  try {
    const authRes = await authorizeMasterAdmin(req);
    if (authRes.rateLimited) {
      return NextResponse.json(
        { success: false, error: `Too many attempts. Locked for ${authRes.resetInSec}s.` },
        { status: 429 }
      );
    }
    if (!authRes.authorized) {
      return NextResponse.json({ success: false, error: 'Master Admin authentication required.' }, { status: 401 });
    }

    const clusterParam = (req.nextUrl.searchParams.get('cluster') || 'all').toLowerCase().trim();
    const forceFresh = req.nextUrl.searchParams.get('fresh') === '1';
    const cached = !forceFresh ? liveSessionsCache.get(clusterParam) : null;
    if (cached && Date.now() - cached.ts < 20_000) {
      return NextResponse.json(cached.payload, {
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
      });
    }

    const includeMain = clusterParam === 'all' || clusterParam === 'main';
    const includeMini = clusterParam === 'all' || clusterParam === 'mini';

    const miniGroups: ServerSessionGroup[] = [];
    const mainGroups: ServerSessionGroup[] = [];

    if (includeMini) {
      const miniByHost = new Map<string, WorkerNodeRecord>();
      const workerIdToHost = new Map<string, string>();
      const dbBotsByHost = new Map<string, Map<string, MiniDbBotMeta>>();
      const creatorByPhone = new Map<string, { creatorUsername?: string; botName?: string }>();
      const orphanDbBots: MiniDbBotMeta[] = [];

      const admin = getSupabaseAdmin();
      const [workerRows, botRows, creatorRows] = await Promise.all([
        fetchAllSupabaseRows<{
          id: string;
          base_url: string;
          is_active: boolean;
          accepting_pairs?: boolean;
          max_sessions: number;
          active_sessions: number;
          ram_mb?: number;
          last_heartbeat_at?: string;
        }>((from, to) =>
          admin
            .from('worker_nodes')
            .select('id, base_url, is_active, accepting_pairs, max_sessions, active_sessions, ram_mb, last_heartbeat_at')
            .eq('is_active', true)
            .range(from, to)
        ),
        fetchAllSupabaseRows<{
          id: string;
          creator_id: string | null;
          phone_number: string;
          status: string;
          worker_node_id: string | null;
          updated_at: string;
        }>((from, to) =>
          admin
            .from('bot_instances')
            .select('id, creator_id, phone_number, status, worker_node_id, updated_at')
            .order('updated_at', { ascending: false })
            .range(from, to)
        ),
        fetchAllSupabaseRows<{ id: string; username: string; bot_name: string }>((from, to) =>
          admin
            .from('creators')
            .select('id, username, bot_name')
            .range(from, to)
        )
      ]);

      const creatorMap = new Map<string, { username: string; botName: string }>();
      for (const c of creatorRows) {
        if (c?.id) {
          creatorMap.set(String(c.id), {
            username: String(c.username || ''),
            botName: String(c.bot_name || '')
          });
        }
      }

      const canonicalMiniUrls = getConfiguredEnvWorkerUrls().map((u) => canonicalWorkerUrl(u)).filter(Boolean);
      const canonicalMiniHosts = new Set(canonicalMiniUrls.map((u) => urlHostKey(u)));
      const recentHbCutoff = Date.now() - 24 * 60 * 60 * 1000;

      for (const w of workerRows) {
        const cleanUrl = canonicalWorkerUrl(w?.base_url || '');
        if (!cleanUrl) continue;
        const host = urlHostKey(cleanUrl);
        const rawId = String(w.id || '').trim();
        if (rawId) workerIdToHost.set(rawId, host);

        const hbMs = w.last_heartbeat_at ? new Date(w.last_heartbeat_at).getTime() : 0;
        const isFreshExtra = hbMs > recentHbCutoff;
        if (!canonicalMiniHosts.has(host) && !isFreshExtra) {
          continue;
        }

        const existing = miniByHost.get(host);
        const preferredId =
          rawId && !rawId.startsWith('w-')
            ? rawId
            : existing?.id || deriveSlug(cleanUrl, rawId);

        miniByHost.set(host, {
          id: preferredId,
          base_url: existing?.base_url?.startsWith('https://') ? existing.base_url : cleanUrl,
          max_sessions: Math.max(Number(w.max_sessions || 40), existing?.max_sessions || 40),
          active_sessions: Math.max(Number(w.active_sessions || 0), existing?.active_sessions || 0),
          ram_mb: Number(w.ram_mb || existing?.ram_mb || 0),
          accepting_pairs: w.accepting_pairs !== false,
          is_active: true,
          last_heartbeat_at: w.last_heartbeat_at || existing?.last_heartbeat_at
        });
      }

      canonicalMiniUrls.forEach((cleanUrl, idx) => {
        const host = urlHostKey(cleanUrl);
        const slug = deriveSlug(cleanUrl, idx === 0 ? 'mini-1' : undefined);
        workerIdToHost.set(slug, host);
        if (!miniByHost.has(host)) {
          miniByHost.set(host, {
            id: slug,
            base_url: cleanUrl,
            max_sessions: 40,
            active_sessions: 0,
            ram_mb: 0,
            accepting_pairs: true,
            is_active: true
          });
        }
      });

      for (const b of botRows) {
        const plainPhone = cleanWhatsAppDigits(decryptPhone(b?.phone_number));
        if (!plainPhone) continue;
        const cInfo = b?.creator_id ? creatorMap.get(String(b.creator_id)) : undefined;
        if (cInfo) {
          creatorByPhone.set(plainPhone, {
            creatorUsername: cInfo.username,
            botName: cInfo.botName
          });
        }
        const wId = String(b?.worker_node_id || '').trim();
        const host = workerIdToHost.get(wId) || '';
        const item: MiniDbBotMeta = {
          phone: plainPhone,
          dbStatus: String(b?.status || 'disconnected'),
          workerNodeId: wId,
          creatorUsername: cInfo?.username,
          botName: cInfo?.botName
        };

        if (host && miniByHost.has(host)) {
          let phoneMap = dbBotsByHost.get(host);
          if (!phoneMap) {
            phoneMap = new Map();
            dbBotsByHost.set(host, phoneMap);
          }
          const prev = phoneMap.get(plainPhone);
          if (!prev || (item.dbStatus === 'connected' && prev.dbStatus !== 'connected')) {
            phoneMap.set(plainPhone, item);
          }
        } else if (item.dbStatus === 'connected' || item.dbStatus === 'pairing') {
          orphanDbBots.push(item);
        }
      }

      const probedMini = await runInBatches(
        Array.from(miniByHost.entries()),
        25,
        ([host, w]) => probeMiniNode(w, Array.from(dbBotsByHost.get(host)?.values() || []), creatorByPhone)
      );
      miniGroups.push(...probedMini);

      if (orphanDbBots.length > 0) {
        const seenMiniPhones = new Set(miniGroups.flatMap((g) => g.numbers.map((n) => n.phone)));
        const missingOrphans = orphanDbBots.filter((o) => !seenMiniPhones.has(o.phone));
        if (missingOrphans.length > 0) {
          const numbers: PairedSessionNumberItem[] = missingOrphans.map((o) => ({
            phone: o.phone,
            formattedPhone: formatPhoneE164(o.phone),
            name: o.botName || '',
            status: o.dbStatus === 'connected' ? 'connected' : 'connecting',
            cluster: 'mini',
            nodeId: o.workerNodeId || 'supabase-pool',
            creatorUsername: o.creatorUsername,
            botName: o.botName,
            source: 'supabase',
            country: detectCountryFromPhone(o.phone)
          }));
          miniGroups.push({
            cluster: 'mini',
            nodeId: 'supabase-pool',
            baseUrl: 'supabase://bot_instances',
            online: true,
            supportsFullList: false,
            liveActiveCount: numbers.filter((n) => n.status === 'connected').length,
            connectingCount: numbers.filter((n) => n.status === 'connecting').length,
            pairedCount: numbers.length,
            maxSlots: numbers.length,
            ramMb: 0,
            numbers
          });
        }
      }
    }

    // Run Main in clean batches of 20 AFTER Mini (zero socket pool saturation!)
    if (includeMain) {
      const mainUrls = getConfiguredMainNodes();
      const probedMain = await runInBatches(mainUrls, 20, probeMainNode);
      mainGroups.push(...probedMain);
    }

    const aggregated = aggregateClusterTelemetry([...miniGroups, ...mainGroups]);
    const responsePayload = {
      success: true,
      fetchedAt: new Date().toISOString(),
      ...aggregated
    };
    liveSessionsCache.set(clusterParam, { ts: Date.now(), payload: responsePayload });

    return NextResponse.json(
      responsePayload,
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load live cluster sessions';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
