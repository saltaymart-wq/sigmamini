import crypto from 'crypto';
import { getSupabaseAdmin } from './supabaseClients';
import { fetchWithClusterSecretFallback, getEffectiveClusterSecret, isSafeHttpUrl } from './security';
import { decryptPhone } from './cryptoPhone';

export interface WorkerNodeRecord {
  id: string;
  base_url: string;
  max_sessions: number;
  active_sessions: number;
  ram_mb: number;
  accepting_pairs: boolean;
  is_active: boolean;
  last_heartbeat_at?: string;
}

export const RAM_SOFT_LIMIT_MB = 465;

const DEFAULT_MINI_WORKER_URLS = [
  'https://saqib-mini-1-3a919f476575.herokuapp.com',
  'https://saqib-mini-2-6449ffb53a04.herokuapp.com',
  'https://saqib-mini-3-c540db8ae8f4.herokuapp.com',
  'https://saqib-mini-4-0e8047646612.herokuapp.com',
  'https://saqib-mini-5-84b97d038858.herokuapp.com',
  'https://saqib-mini-6-930ca575b43a.herokuapp.com',
  'https://saqib-mini-7-313ddcd8cf99.herokuapp.com',
  'https://saqib-mini-8-75014adacb2a.herokuapp.com',
  'https://saqib-mini-9-ef0692a2d78d.herokuapp.com',
  'https://saqib-mini-10-1ea9f9e292e3.herokuapp.com',
  'https://saqib-mini-11-6e3172329dff.herokuapp.com',
  'https://saqib-mini-12-40af462c9eb4.herokuapp.com',
  'https://saqib-mini-13-077bba38e565.herokuapp.com',
  'https://saqib-mini-14-111844f3f29b.herokuapp.com',
  'https://saqib-mini-15-ea36a368d247.herokuapp.com',
  'https://saqib-mini-16-f351f27b05ef.herokuapp.com',
  'https://saqib-mini-17-41bec4786ff6.herokuapp.com',
  'https://saqib-mini-18-cb7f4d01d40c.herokuapp.com',
  'https://saqib-mini-19-c4f4c85ab670.herokuapp.com',
  'https://saqib-mini-20-e4326e6fba71.herokuapp.com'
];

export const LEGACY_SUSPENDED_HOST_RE = /(sigmaminibot|sigmamd|sigmmd|sihmdmd|sigdmamd|saqibmd)/i;

function mergeEnvAndDefaultUrls(
  envValue: string | undefined,
  defaults: string[],
  excludeRe?: RegExp
): string[] {
  const envUrls = String(envValue || '')
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => isSafeHttpUrl(u) && !(excludeRe && excludeRe.test(u)));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of [...envUrls, ...defaults]) {
    const clean = u.trim().replace(/\/+$/, '');
    if (clean && isSafeHttpUrl(clean) && !(excludeRe && excludeRe.test(clean)) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function getConfiguredEnvWorkerUrls(): string[] {
  return mergeEnvAndDefaultUrls(
    process.env.MINI_WORKER_NODES,
    DEFAULT_MINI_WORKER_URLS,
    LEGACY_SUSPENDED_HOST_RE
  );
}

export function getConfiguredMainNodes(): string[] {
  const defaults = [
    'https://saqib-server-1-076e22a3c590.herokuapp.com',
    'https://saqib-server-2-ba7c1c44b953.herokuapp.com',
    'https://saqib-server-3-6be94add51c8.herokuapp.com',
    'https://saqib-server-4-2069ebd9efe7.herokuapp.com',
    'https://saqib-server-5-74e64d27b738.herokuapp.com',
    'https://saqib-server-6-c681c6cf3155.herokuapp.com',
    'https://saqib-server-7-38c5c030e868.herokuapp.com',
    'https://saqib-server-8-67021ca4cc3b.herokuapp.com',
    'https://saqib-server-9-a1e3c4804035.herokuapp.com',
    'https://saqib-server-10-ebeae0491828.herokuapp.com',
    'https://saqib-server-11-428da77dc774.herokuapp.com',
    'https://saqib-server-12-00303297f90d.herokuapp.com',
    'https://saqib-server-13-0798ba283923.herokuapp.com',
    'https://saqib-server-14-7a2aafbd1fcd.herokuapp.com',
    'https://saqib-server-15-85234f0d0793.herokuapp.com',
    'https://saqib-server-16-5beb914bb143.herokuapp.com',
    'https://saqib-server-17-be31946231ec.herokuapp.com',
    'https://saqib-server-18-5c8f32ef102e.herokuapp.com',
    'https://saqib-server-19-18e32993a928.herokuapp.com',
    'https://saqib-server-20-51a4d128fadb.herokuapp.com',
    'https://saqib-server-21-72dc25f40eb6.herokuapp.com',
    'https://saqib-server-22-af007a70efd4.herokuapp.com',
    'https://saqib-server-23-e5a47f8c76a4.herokuapp.com',
    'https://saqib-server-24-d0648e0e711e.herokuapp.com',
    'https://saqib-server-25-994b525913ea.herokuapp.com',
    'https://saqib-server-26-0298d6fb9d92.herokuapp.com',
    'https://saqib-server-27-acde16db7ea6.herokuapp.com',
    'https://saqib-server-28-08d52bcc6b53.herokuapp.com',
    'https://saqib-server-29-bdbe918ba16c.herokuapp.com',
    'https://saqib-server-30-a8d16a8c7046.herokuapp.com',
    'https://saqib-server-31-2cfc069343be.herokuapp.com',
    'https://saqib-server-32-5ec4794e40eb.herokuapp.com',
    'https://saqib-server-33-705630411009.herokuapp.com',
    'https://saqib-server-34-d80ebb0df762.herokuapp.com',
    'https://saqib-server-35-9e299fe54c66.herokuapp.com',
    'https://saqib-server-36-d215b4ed2a16.herokuapp.com',
    'https://saqib-server-37-42a417780c52.herokuapp.com',
    'https://saqib-server-38-882405e78b53.herokuapp.com',
    'https://saqib-server-39-4b0cf85b22d2.herokuapp.com',
    'https://saqib-server-40-806a3c0f04c7.herokuapp.com',
    'https://saqib-server-41-86cceb9f1960.herokuapp.com',
    'https://saqib-server-42-ceb48199e846.herokuapp.com',
    'https://saqib-server-43-03a75158d50f.herokuapp.com',
    'https://saqib-server-44-247c9808fbc9.herokuapp.com',
    'https://saqib-server-45-f089a8f09ab6.herokuapp.com',
    'https://saqib-server-46-4c9193e68434.herokuapp.com',
    'https://saqib-server-47-956e07b4de89.herokuapp.com',
    'https://saqib-server-48-626e8043ca8c.herokuapp.com',
    'https://saqib-server-49-e6e4cc9b4cb4.herokuapp.com',
    'https://saqib-server-50-5bf3a7f03ccb.herokuapp.com',
    'https://saqib-server-51-09303cac3611.herokuapp.com',
    'https://saqib-server-52-275b2e44dc85.herokuapp.com',
    'https://saqib-server-53-76f8d930663f.herokuapp.com',
    'https://saqib-server-54-74039a639101.herokuapp.com',
    'https://saqib-server-55-68474404513f.herokuapp.com',
    'https://saqib-server-56-1ab55b46be9a.herokuapp.com',
    'https://saqib-server-57-cdfe52234d8c.herokuapp.com',
    'https://saqib-server-58-4be4ad3cb792.herokuapp.com',
    'https://saqib-server-59-0154eb21c88c.herokuapp.com',
    'https://saqib-server-60-f67d0cffce0b.herokuapp.com',
    'https://web-production-08da5300.up.railway.app'
  ];
  return mergeEnvAndDefaultUrls(process.env.MAIN_BOT_NODES, defaults);
}

export function parseWorkerUrlList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw || '').split(/[\s,;]+/)) {
    let clean = part.trim().replace(/\/+$/, '');
    if (!clean) continue;
    if (!/^https?:\/\//i.test(clean) && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean)) {
      clean = `https://${clean}`;
    }
    if (isSafeHttpUrl(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function deriveUniqueWorkerIdForUrl(baseUrl: string, reportedWorkerId?: unknown): string {
  const saqibMiniMatch = baseUrl.match(/saqib-mini-(\d+)-/);
  if (saqibMiniMatch) return `mini-${saqibMiniMatch[1]}`;
  if (baseUrl.includes('sigmaminibot-8fdafb0f00ef')) return 'mini-1';
  const candidate = String(reportedWorkerId || '').trim().slice(0, 48);
  if (candidate && candidate !== 'mini-1' && !candidate.startsWith('unidentified-')) {
    return candidate;
  }
  const slug = baseUrl
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split('.')[0]
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return slug || `w-${crypto.createHash('sha1').update(baseUrl).digest('hex').slice(0, 12)}`;
}

/**
 * Probes all target Heroku worker URLs in batches of 25:
 * - Wakes up freshly deployed 0-Config-Var Heroku dynos
 * - Triggers their incoming Host-header auto-identity & 24/7 keepalive
 * - Upserts their live slot/RAM metrics into Supabase `worker_nodes`
 */
export async function syncAndWakeWorkerNodes(
  extraUrls: string[] = [],
  options: { onlyPassedUrls?: boolean } = {}
): Promise<{
  totalChecked: number;
  onlineCount: number;
  offlineUrls: string[];
}> {
  const admin = getSupabaseAdmin();
  const { data: existingRows } = await admin
    .from('worker_nodes')
    .select('id, base_url')
    .limit(500);

  const existingIdByUrl = new Map<string, string>();
  const existingUrlById = new Map<string, string>();
  const legacyIdsToDelete: string[] = [];
  const urlSet = new Set<string>();

  for (const r of existingRows || []) {
    const cleanUrl = String(r.base_url || '').trim().replace(/\/+$/, '');
    if (!cleanUrl) continue;
    if (LEGACY_SUSPENDED_HOST_RE.test(cleanUrl)) {
      legacyIdsToDelete.push(String(r.id));
      continue;
    }
    existingIdByUrl.set(cleanUrl, String(r.id));
    existingUrlById.set(String(r.id), cleanUrl);
    if (!options.onlyPassedUrls && isSafeHttpUrl(cleanUrl)) urlSet.add(cleanUrl);
  }
  if (legacyIdsToDelete.length > 0 && !options.onlyPassedUrls) {
    try { await admin.from('worker_nodes').delete().in('id', legacyIdsToDelete); } catch {}
  }
  const sourceUrls = options.onlyPassedUrls ? extraUrls : [...getConfiguredEnvWorkerUrls(), ...extraUrls];
  for (const u of sourceUrls) {
    const clean = String(u || '').trim().replace(/\/+$/, '');
    if (isSafeHttpUrl(clean) && !LEGACY_SUSPENDED_HOST_RE.test(clean)) urlSet.add(clean);
  }

  const allUrls = Array.from(urlSet);
  const BATCH_SIZE = 25;
  let onlineCount = 0;
  const offlineUrls: string[] = [];

  for (let i = 0; i < allUrls.length; i += BATCH_SIZE) {
    const batch = allUrls.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (baseUrl) => {
        try {
          const res = await fetch(`${baseUrl}/health?wake=1`, {
            signal: AbortSignal.timeout(5500),
            cache: 'no-store'
          });
          if (!res.ok) return { baseUrl, ok: false as const };
          const d = await res.json().catch(() => null);
          if (!d || typeof d !== 'object') return { baseUrl, ok: false as const };

          const active = typeof d.activeSessions === 'number' ? d.activeSessions : (d.connected ? 1 : 0);
          const max = Math.max(1, Math.min(80, Number(d.maxSessions) || 40));
          const ram = Math.max(0, Number(d.ramUsageMb) || 0);
          const accepting = d.acceptingPairs !== undefined ? Boolean(d.acceptingPairs) : (active < max && ram < RAM_SOFT_LIMIT_MB);
          return {
            baseUrl,
            ok: true as const,
            reportedId: d.workerId,
            active,
            max,
            ram,
            accepting
          };
        } catch {
          return { baseUrl, ok: false as const };
        }
      })
    );

    for (const item of settled) {
      if (!item.ok) {
        offlineUrls.push(item.baseUrl);
        continue;
      }
      onlineCount++;
      const existingId = existingIdByUrl.get(item.baseUrl);
      const metrics = {
        max_sessions: item.max,
        active_sessions: item.active,
        ram_mb: item.ram,
        accepting_pairs: item.accepting,
        is_active: true,
        last_heartbeat_at: new Date().toISOString()
      };

      if (existingId) {
        await admin.from('worker_nodes').update(metrics).eq('id', existingId);
      } else {
        let newId = deriveUniqueWorkerIdForUrl(item.baseUrl, item.reportedId);
        const ownerUrl = existingUrlById.get(newId);
        if (ownerUrl && ownerUrl !== item.baseUrl) {
          newId = `w-${crypto.createHash('sha1').update(item.baseUrl).digest('hex').slice(0, 12)}`;
        }
        await admin.from('worker_nodes').upsert({ id: newId, base_url: item.baseUrl, ...metrics }, { onConflict: 'base_url' });
        existingIdByUrl.set(item.baseUrl, newId);
        existingUrlById.set(newId, item.baseUrl);
      }
    }
  }

  return { totalChecked: allUrls.length, onlineCount, offlineUrls };
}

export async function listAllWorkerNodes(): Promise<WorkerNodeRecord[]> {
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from('worker_nodes')
    .select('*')
    .eq('is_active', true)
    .order('active_sessions', { ascending: true })
    .limit(500);

  const envUrls = getConfiguredEnvWorkerUrls();

  const dbNodes = ((Array.isArray(data) ? data : []) as WorkerNodeRecord[]).filter((n) => {
    const clean = String(n.base_url || '').trim().replace(/\/+$/, '');
    if (!clean) return false;
    if (LEGACY_SUSPENDED_HOST_RE.test(clean)) return false;
    return true;
  });
  const knownUrls = new Set(dbNodes.map((n) => n.base_url.replace(/\/+$/, '')));
  envUrls.forEach((url, i) => {
    if (!knownUrls.has(url)) {
      dbNodes.push({
        id: deriveUniqueWorkerIdForUrl(url) || `env-mini-${i + 1}`,
        base_url: url,
        max_sessions: 40,
        active_sessions: 0,
        ram_mb: 0,
        accepting_pairs: true,
        is_active: true
      });
    }
  });

  return dbNodes;
}

export async function selectCandidateWorkerNodes(limit = 5): Promise<WorkerNodeRecord[]> {
  const nodes = await listAllWorkerNodes();
  if (!nodes.length) return [];

  const nowMs = Date.now();
  const FRESH_MS = 25 * 60 * 1000;
  const sorted = [...nodes].sort((a, b) => {
    const aHb = a.last_heartbeat_at ? new Date(a.last_heartbeat_at).getTime() : 0;
    const bHb = b.last_heartbeat_at ? new Date(b.last_heartbeat_at).getTime() : 0;
    const aFresh = aHb > 0 ? nowMs - aHb <= FRESH_MS : false;
    const bFresh = bHb > 0 ? nowMs - bHb <= FRESH_MS : false;
    const aReady = aFresh && a.accepting_pairs !== false && a.active_sessions < a.max_sessions && a.ram_mb < RAM_SOFT_LIMIT_MB;
    const bReady = bFresh && b.accepting_pairs !== false && b.active_sessions < b.max_sessions && b.ram_mb < RAM_SOFT_LIMIT_MB;
    if (aReady !== bReady) return aReady ? -1 : 1;
    const aAccept = a.accepting_pairs !== false && a.active_sessions < a.max_sessions;
    const bAccept = b.accepting_pairs !== false && b.active_sessions < b.max_sessions;
    if (aAccept !== bAccept) return aAccept ? -1 : 1;
    if (aFresh !== bFresh) return aFresh ? -1 : 1;
    return (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb);
  });

  // Probe up to 20 worker nodes in parallel so full mini-1/mini-2 nodes never mask open mini-3..mini-20 workers
  const probeTargets = sorted.slice(0, 20);
  const probed = await Promise.all(
    probeTargets.map(async (node) => {
      try {
        const res = await fetch(`${node.base_url.replace(/\/+$/, '')}/health`, {
          signal: AbortSignal.timeout(2200),
          cache: 'no-store'
        });
        if (!res.ok) return null;
        const d = await res.json();
        const active = typeof d.activeSessions === 'number'
          ? d.activeSessions
          : (d.connected ? 1 : 0);
        const max = typeof d.maxSessions === 'number' ? d.maxSessions : (node.max_sessions || 40);
        const ram = typeof d.ramUsageMb === 'number' ? d.ramUsageMb : (node.ram_mb || 0);
        const accepting = d.acceptingPairs !== undefined ? Boolean(d.acceptingPairs) : (active < max && ram < RAM_SOFT_LIMIT_MB);
        return {
          ...node,
          id: deriveUniqueWorkerIdForUrl(node.base_url, d.workerId) || node.id,
          active_sessions: active,
          max_sessions: max,
          ram_mb: ram,
          accepting_pairs: accepting
        } as WorkerNodeRecord;
      } catch {
        return null;
      }
    })
  );

  const healthy = probed
    .filter((n): n is WorkerNodeRecord => Boolean(n && n.accepting_pairs && n.active_sessions < n.max_sessions && n.ram_mb < RAM_SOFT_LIMIT_MB))
    .sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb));

  const warm = probed
    .filter((n): n is WorkerNodeRecord => Boolean(n && n.active_sessions < n.max_sessions))
    .sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb));

  const out: WorkerNodeRecord[] = [];
  const seen = new Set<string>();
  for (const n of [...healthy, ...warm]) {
    if (!seen.has(n.base_url)) {
      seen.add(n.base_url);
      out.push(n);
      if (out.length >= limit) break;
    }
  }

  if (out.length > 0) return out;
  return sorted.filter((n) => n.accepting_pairs !== false && n.active_sessions < n.max_sessions).slice(0, limit);
}

export async function selectBestWorkerNode(): Promise<WorkerNodeRecord | null> {
  const candidates = await selectCandidateWorkerNodes(1);
  return candidates[0] || null;
}

export async function notifyWorkersRefreshTenant(
  creatorId: string,
  tenantConfig?: Record<string, unknown> | null
): Promise<void> {
  const secret = getEffectiveClusterSecret();
  if (!secret || !creatorId) return;

  const admin = getSupabaseAdmin();
  const { data: activeBots } = await admin
    .from('bot_instances')
    .select('worker_node_id')
    .eq('creator_id', creatorId)
    .in('status', ['pairing', 'connected']);

  const workerIds = Array.from(new Set((activeBots || []).map((b) => b.worker_node_id).filter(Boolean)));
  if (!workerIds.length) return;

  const { data: workers } = await admin
    .from('worker_nodes')
    .select('base_url')
    .in('id', workerIds);

  await Promise.allSettled(
    (workers || []).map((w) =>
      fetchWithClusterSecretFallback(
        `${String(w.base_url).replace(/\/+$/, '')}/internal/refresh-tenant`,
        (clusterSecret) => ({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cluster-secret': clusterSecret
          },
          body: JSON.stringify({ creatorId, secret: clusterSecret, ...(tenantConfig ? { tenantConfig } : {}) }),
          signal: AbortSignal.timeout(4500)
        })
      )
    )
  );
}

export interface PlatformQuotaConfig {
  freeMaxBots: number;
  proMaxBots: number;
  proReferralsRequired: number;
}

export const DEFAULT_PLATFORM_QUOTA: PlatformQuotaConfig = {
  freeMaxBots: 1,
  proMaxBots: 8,
  proReferralsRequired: 15
};

export const STRICT_MAX_BOTS_PER_CREATOR = 8;
export const UNLIMITED_MAX_PAIRS = 9999;

let cachedQuotaCfg: { val: PlatformQuotaConfig; exp: number } | null = null;

export async function getPlatformQuotaConfig(): Promise<PlatformQuotaConfig> {
  if (cachedQuotaCfg && Date.now() < cachedQuotaCfg.exp) {
    return cachedQuotaCfg.val;
  }
  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from('platform_controls')
      .select('free_max_bots, pro_max_bots, pro_referrals_required')
      .eq('id', 'global')
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_PLATFORM_QUOTA };
    }

    const freeMaxBots = Math.max(0, Math.min(500, Number(data.free_max_bots ?? DEFAULT_PLATFORM_QUOTA.freeMaxBots)));
    const proMaxBots = Math.max(1, Math.min(500, Number(data.pro_max_bots ?? DEFAULT_PLATFORM_QUOTA.proMaxBots)));
    const proReferralsRequired = Math.max(
      1,
      Math.min(500, Number(data.pro_referrals_required ?? DEFAULT_PLATFORM_QUOTA.proReferralsRequired))
    );

    const out = { freeMaxBots, proMaxBots, proReferralsRequired };
    cachedQuotaCfg = { val: out, exp: Date.now() + 60000 };
    return out;
  } catch {
    return { ...DEFAULT_PLATFORM_QUOTA };
  }
}

export function getEffectiveCreatorQuota(
  creator: {
    plan?: string | null;
    max_pairs?: number | null;
    verified_referrals_count?: number | null;
    is_suspended?: boolean | null;
    is_unlimited?: boolean | null;
  },
  quotaConfig: PlatformQuotaConfig = DEFAULT_PLATFORM_QUOTA
) {
  if (creator?.is_suspended) {
    return { isPro: false, isUnlimited: false, maxPairs: 0 };
  }
  const isUnlimited = Boolean(
    creator?.is_unlimited || Number(creator?.max_pairs || 0) >= UNLIMITED_MAX_PAIRS
  );
  if (isUnlimited) {
    return { isPro: true, isUnlimited: true, maxPairs: UNLIMITED_MAX_PAIRS };
  }

  const refs = Number(creator?.verified_referrals_count || 0);
  const isPro = creator?.plan === 'pro' || refs >= quotaConfig.proReferralsRequired;
  const rawMax = creator?.max_pairs !== null && creator?.max_pairs !== undefined ? Number(creator.max_pairs) : null;

  if (isPro) {
    const maxPairs =
      creator?.plan === 'pro'
        ? Math.max(1, rawMax !== null && rawMax > 0 ? rawMax : quotaConfig.proMaxBots)
        : Math.max(quotaConfig.proMaxBots, rawMax || 0);
    return { isPro: true, isUnlimited: false, maxPairs };
  }

  const maxPairs = rawMax !== null && rawMax >= 0 ? rawMax : quotaConfig.freeMaxBots;
  return { isPro: false, isUnlimited: false, maxPairs };
}

export interface ReconciledBotRow {
  id: string;
  phone_number: string;
  worker_node_id: string | null;
  status: string;
  updated_at: string;
}

/**
 * Reconciles bot_instances with live worker sockets so disconnected WhatsApp bots
 * automatically release creator slots for instant re-pairing.
 * Pass `{ probeWorkers: false, noStore: false }` from public SSR/ISR pages
 * so page renders stay pure DB reads without external POST worker calls.
 */
export async function reconcileCreatorBotInstances(
  creatorId: string,
  options: { noStore?: boolean; probeWorkers?: boolean } = {}
): Promise<ReconciledBotRow[]> {
  const noStore = options.noStore !== false;
  const probeWorkers = options.probeWorkers !== false;
  const admin = getSupabaseAdmin();

  const staleCutoffMs = Date.now() - 75 * 1000;
  const stalePairingCutoff = new Date(staleCutoffMs).toISOString();

  if (probeWorkers) {
    await admin
      .from('bot_instances')
      .delete()
      .eq('creator_id', creatorId)
      .eq('status', 'pairing')
      .lt('updated_at', stalePairingCutoff);
  }

  const { data: rows } = await admin
    .from('bot_instances')
    .select('id, phone_number, worker_node_id, status, updated_at')
    .eq('creator_id', creatorId)
    .in('status', ['pairing', 'connected']);

  const bots = ((rows || []) as ReconciledBotRow[]).filter(
    (b) => b.status !== 'pairing' || new Date(b.updated_at).getTime() >= staleCutoffMs
  );
  if (!probeWorkers) return bots;

  const secret = getEffectiveClusterSecret();
  if (!bots.length || !secret) return bots;

  const workerIds = Array.from(new Set(bots.map((b) => b.worker_node_id).filter(Boolean) as string[]));
  const workerBaseMap = new Map<string, string>();

  if (workerIds.length > 0) {
    const { data: dbWorkers } = await admin
      .from('worker_nodes')
      .select('id, base_url')
      .in('id', workerIds);
    for (const w of dbWorkers || []) {
      if (w?.id && w?.base_url) {
        workerBaseMap.set(w.id, String(w.base_url).replace(/\/+$/, ''));
      }
    }
  }

  const fallbackWorkerUrl = getConfiguredEnvWorkerUrls()[0] || 'https://saqib-mini-1-3a919f476575.herokuapp.com';
  const groupedPhones = new Map<string, ReconciledBotRow[]>();
  for (const bot of bots) {
    const baseUrl = (bot.worker_node_id && workerBaseMap.get(bot.worker_node_id)) || fallbackWorkerUrl;
    const list = groupedPhones.get(baseUrl) || [];
    list.push(bot);
    groupedPhones.set(baseUrl, list);
  }

  const deadIds: string[] = [];
  const nowMs = Date.now();

  await Promise.all(
    Array.from(groupedPhones.entries()).map(async ([baseUrl, groupBots]) => {
      try {
        const res = await fetchWithClusterSecretFallback(
          `${baseUrl}/internal/check-sessions`,
          (clusterSecret) => ({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cluster-secret': clusterSecret
            },
            body: JSON.stringify({
              secret: clusterSecret,
              phones: groupBots.map((b) => decryptPhone(b.phone_number))
            }),
            signal: AbortSignal.timeout(2500),
            ...(noStore ? { cache: 'no-store' as const } : { next: { revalidate: 30 } })
          })
        );
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (json?.booting) return;
        const statuses = json?.statuses as Record<string, { alive?: boolean }> | undefined;
        if (!statuses || typeof statuses !== 'object') return;

        for (const bot of groupBots) {
          const st = statuses[decryptPhone(bot.phone_number)];
          if (!st) continue;
          const ageMs = nowMs - new Date(bot.updated_at).getTime();
          if (st.alive === false && (bot.status === 'connected' || ageMs > 25000)) {
            deadIds.push(bot.id);
          }
        }
      } catch {
        // Keep rows untouched if worker temporarily timed out
      }
    })
  );

  if (deadIds.length > 0) {
    await admin
      .from('bot_instances')
      .update({ status: 'disconnected', updated_at: new Date().toISOString() })
      .in('id', deadIds);
    const deadSet = new Set(deadIds);
    return bots.filter((b) => !deadSet.has(b.id));
  }

  return bots;
}

/**
 * Disconnects all live sessions owned by a creator across Heroku worker nodes
 * (used when banning or deleting a creator in Master Admin).
 */
export async function disconnectCreatorBotsOnWorkers(creatorId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const secret = getEffectiveClusterSecret();

  const { data: bots } = await admin
    .from('bot_instances')
    .select('id, phone_number, worker_node_id')
    .eq('creator_id', creatorId)
    .in('status', ['pairing', 'connected']);

  if (!bots?.length) return;

  await admin
    .from('bot_instances')
    .update({ status: 'disconnected', updated_at: new Date().toISOString() })
    .eq('creator_id', creatorId);

  if (!secret) return;

  const workerIds = Array.from(new Set(bots.map((b) => b.worker_node_id).filter(Boolean) as string[]));
  const workerBaseMap = new Map<string, string>();
  if (workerIds.length > 0) {
    const { data: dbWorkers } = await admin
      .from('worker_nodes')
      .select('id, base_url')
      .in('id', workerIds);
    for (const w of dbWorkers || []) {
      if (w?.id && w?.base_url) {
        workerBaseMap.set(w.id, String(w.base_url).replace(/\/+$/, ''));
      }
    }
  }
  const fallbackWorkerUrl = getConfiguredEnvWorkerUrls()[0] || 'https://saqib-mini-1-3a919f476575.herokuapp.com';

  await Promise.allSettled(
    bots.map((b) => {
      const plainPhone = decryptPhone(b.phone_number);
      const baseUrl = (b.worker_node_id && workerBaseMap.get(b.worker_node_id)) || fallbackWorkerUrl;
      if (!plainPhone || !baseUrl) return Promise.resolve();
      return fetchWithClusterSecretFallback(
        `${baseUrl}/internal/session-disconnect`,
        (clusterSecret) => ({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cluster-secret': clusterSecret
          },
          body: JSON.stringify({ secret: clusterSecret, phone: plainPhone }),
          signal: AbortSignal.timeout(4500)
        })
      );
    })
  );
}
