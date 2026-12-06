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
  'https://sigmaminibot-8fdafb0f00ef.herokuapp.com',
  'https://sigmamd1-e9ba2ddb7952.herokuapp.com',
  'https://sigmamd2-dac52d0ec315.herokuapp.com',
  'https://sigmamd3-742ea8059ac5.herokuapp.com',
  'https://sigmamd4-3210191dd5b7.herokuapp.com',
  'https://sigmamd5-eeb628662210.herokuapp.com',
  'https://sigmamd6-d1980316af94.herokuapp.com',
  'https://sigmamd7-ac6c1ce80134.herokuapp.com',
  'https://sigmamd8-5a26c622514b.herokuapp.com',
  'https://saqibmd9-ce63fbf0652a.herokuapp.com',
  'https://saqibmd10-576e7bfc2db7.herokuapp.com',
  'https://sigmamd11-da6327734ba1.herokuapp.com',
  'https://sihmdmd12-f8ea58cbb097.herokuapp.com',
  'https://sigmamd13-2486f545961f.herokuapp.com',
  'https://sigmmd14-8543a0648b86.herokuapp.com',
  'https://saqibmd15-628cabe638c0.herokuapp.com',
  'https://sigmamd16-c00d15ff8c04.herokuapp.com',
  'https://sigmamd17-84dcd8aa20f4.herokuapp.com',
  'https://sigmamd18-f07152e853b0.herokuapp.com',
  'https://sigmamd19-d0a4e0873c5a.herokuapp.com',
  'https://sigmamd20-a30563efa030.herokuapp.com',
  'https://sigmamd21-1624ab74c49d.herokuapp.com',
  'https://sigmamd22-06b51f5e22f3.herokuapp.com',
  'https://sigmamd23-a0cf0f49bfe6.herokuapp.com',
  'https://sigmamd24-df0e0cd41a90.herokuapp.com',
  'https://sigmamd26-8fbba774768e.herokuapp.com',
  'https://sigdmamd28-bfcf8eb47785.herokuapp.com',
  'https://sigmamd29-342173701de1.herokuapp.com',
  'https://sigmamd30-90fc78e870f0.herokuapp.com',
  'https://sigmamd31-123bd320243d.herokuapp.com',
  'https://sigmamd32-79bf05309902.herokuapp.com',
  'https://sigmamd33-b2b8ac742fde.herokuapp.com',
  'https://sigmamd34-1a7d6d9adc67.herokuapp.com',
  'https://sigmamd35-ccd293d26124.herokuapp.com',
  'https://sigmamd36-5d667dc537b4.herokuapp.com',
  'https://sigmamd37-0d3b69534d8f.herokuapp.com',
  'https://sigmamd38-17bd7878d5bc.herokuapp.com',
  'https://sigmamd39-54eb87ce8621.herokuapp.com',
  'https://sigmamd40-77197bfe2b35.herokuapp.com',
  'https://sigmamd41-dfd45b8b4c7d.herokuapp.com',
  'https://sigmamd42-13c05d5afc0d.herokuapp.com',
  'https://sigmamd43-356352989436.herokuapp.com',
  'https://sigmamd44-431f0bd71f44.herokuapp.com',
  'https://sigmamd45-a1e9b0757f35.herokuapp.com',
  'https://sigmamd46-18b99224a47a.herokuapp.com',
  'https://sigmamd47-fb9e6d519a8a.herokuapp.com',
  'https://sigmamd48-b45b068f427e.herokuapp.com',
  'https://sigmamd49-f714511a36d2.herokuapp.com',
  'https://sigmamd50-06dc42b24bb8.herokuapp.com',
  'https://sigmamd51-984ec2d4aaf1.herokuapp.com',
  'https://sigmamd52-f7865344e529.herokuapp.com',
  'https://sigmamd53-65fe9c5ee9d2.herokuapp.com',
  'https://sigmamd54-3adc32316bf4.herokuapp.com',
  'https://sigmamd55-27e211c997e6.herokuapp.com',
  'https://sigmamd56-7e251e0f1b37.herokuapp.com',
  'https://sigmamd57-f27de90cd113.herokuapp.com',
  'https://sigmamd58-cc09f9c83439.herokuapp.com',
  'https://sigmamd59-c7133d7086ff.herokuapp.com',
  'https://sigmamd60-1746f6049147.herokuapp.com',
  'https://sigmamd61-aaa1aa4527f6.herokuapp.com',
  'https://sigmamd62-64e76cc30b0b.herokuapp.com',
  'https://sigmamd63-b010115edca4.herokuapp.com',
  'https://sigmamd64-93133b9588ee.herokuapp.com',
  'https://sigmamd65-513396346c4e.herokuapp.com',
  'https://sigmamd66-7b94c0539741.herokuapp.com',
  'https://sigmamd67-4f50f82a3fd4.herokuapp.com',
  'https://sigmamd68-6816e1221d4d.herokuapp.com',
  'https://sigmamd69-1d5853f024c4.herokuapp.com',
  'https://sigmamd70-4154ec3e8689.herokuapp.com',
  'https://sigmamd71-cf999c1c8433.herokuapp.com',
  'https://sigmamd72-82238b21833d.herokuapp.com',
  'https://sigmamd73-c0e11a9200b5.herokuapp.com',
  'https://sigmamd74-98481a8e11e7.herokuapp.com',
  'https://sigmamd75-867a657849c4.herokuapp.com',
  'https://sigmamd76-46d3ed79badd.herokuapp.com',
  'https://sigmamd77-9b3548e6f658.herokuapp.com',
  'https://sigmamd78-66854bfed41d.herokuapp.com',
  'https://sigmamd79-074224addbaf.herokuapp.com',
  'https://sigmamd80-ec69caf44b20.herokuapp.com',
  'https://sigmamd81-68b92dba5fa9.herokuapp.com',
  'https://sigmamd82-720c1287bbf4.herokuapp.com'
];

function mergeEnvAndDefaultUrls(envValue: string | undefined, defaults: string[]): string[] {
  const envUrls = String(envValue || '')
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => isSafeHttpUrl(u));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of [...envUrls, ...defaults]) {
    const clean = u.trim().replace(/\/+$/, '');
    if (clean && isSafeHttpUrl(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function getConfiguredEnvWorkerUrls(): string[] {
  return mergeEnvAndDefaultUrls(process.env.MINI_WORKER_NODES, DEFAULT_MINI_WORKER_URLS);
}

export function getConfiguredMainNodes(): string[] {
  const defaults = [
    'https://saqib-bot-v1-d3ecc6f0292e.herokuapp.com',
    'https://saqib-bot-s2-1cceb03e9698.herokuapp.com',
    'https://saqibbot3-bb2b46aa1cb4.herokuapp.com',
    'https://saqibot4-1469f73b3d77.herokuapp.com',
    'https://saqibbot5-5ffa090fe31f.herokuapp.com',
    'https://saqibot6-061b6d17645d.herokuapp.com',
    'https://saqibot7-b9d00e67a587.herokuapp.com',
    'https://saqibbot8-f10fafc8b934.herokuapp.com',
    'https://saqibbot9-bebb531508e3.herokuapp.com',
    'https://saqibot10-d27e9f3ad01e.herokuapp.com',
    'https://saqibbot11-815563078799.herokuapp.com',
    'https://saqibbot12-2fb338ff529a.herokuapp.com',
    'https://saqibot13-392b066b37a5.herokuapp.com',
    'https://saqibbot14-d84e8d59500a.herokuapp.com',
    'https://saqibbot16-b071c813d801.herokuapp.com',
    'https://saqibot17-a471970ef223.herokuapp.com',
    'https://saqibbot18-45854000f60b.herokuapp.com',
    'https://saqibbot19-bb306a89a5f4.herokuapp.com',
    'https://saqibot20-317bb68e4db0.herokuapp.com',
    'https://saqibbot21-ac7859f5f0fb.herokuapp.com',
    'https://saqibbot22-9318c2de0250.herokuapp.com',
    'https://saqibot23-1f4bec48d0f2.herokuapp.com',
    'https://saqibbot25-46c4cf949a77.herokuapp.com',
    'https://saqibot25-0974df36edd8.herokuapp.com',
    'https://saqibot26-69a8011cc819.herokuapp.com',
    'https://saqibot27-1c1d295781fa.herokuapp.com',
    'https://saqibbot28-658e7de676c8.herokuapp.com',
    'https://saqibot29-94eae3596692.herokuapp.com',
    'https://saqibot30-e89854c3fef2.herokuapp.com',
    'https://saqibot32-daa98fd51f65.herokuapp.com',
    'https://saqibot33-454998cdc49b.herokuapp.com',
    'https://saqibot34-88b9afd45ae5.herokuapp.com',
    'https://saqibot35-b5a65594dc78.herokuapp.com',
    'https://saqibot36-822da6a7cddd.herokuapp.com',
    'https://saqibot37-46d3819a472c.herokuapp.com',
    'https://saqibot38-520caade1fd3.herokuapp.com',
    'https://saqibot39-6fa296b89e98.herokuapp.com',
    'https://saqibot40-d19a79bf6170.herokuapp.com',
    'https://saqibbot41-fd5991fd6038.herokuapp.com',
    'https://saqibbot42-18e1d04afef3.herokuapp.com',
    'https://saqibot43-4ac9ae252f6b.herokuapp.com',
    'https://saqibobot44-6379b396e027.herokuapp.com',
    'https://saqibot45-4fee2ad8369c.herokuapp.com',
    'https://saqibbt46-3c399938d5a6.herokuapp.com',
    'https://saqibot47-6f2e03e874fc.herokuapp.com',
    'https://saqibot48-ac004fb8d44b.herokuapp.com',
    'https://saqibot49-e792da7c6864.herokuapp.com',
    'https://saqibot50-d29d71852e9a.herokuapp.com',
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
  const urlSet = new Set<string>();

  for (const r of existingRows || []) {
    const cleanUrl = String(r.base_url || '').trim().replace(/\/+$/, '');
    if (cleanUrl) {
      existingIdByUrl.set(cleanUrl, String(r.id));
      existingUrlById.set(String(r.id), cleanUrl);
      if (!options.onlyPassedUrls && isSafeHttpUrl(cleanUrl)) urlSet.add(cleanUrl);
    }
  }
  const sourceUrls = options.onlyPassedUrls ? extraUrls : [...getConfiguredEnvWorkerUrls(), ...extraUrls];
  for (const u of sourceUrls) {
    const clean = String(u || '').trim().replace(/\/+$/, '');
    if (isSafeHttpUrl(clean)) urlSet.add(clean);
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

  const dbNodes = (Array.isArray(data) ? data : []) as WorkerNodeRecord[];
  const knownUrls = new Set(dbNodes.map((n) => n.base_url.replace(/\/+$/, '')));

  // Ensure env-configured workers are represented even before their first heartbeat
  const envUrls = getConfiguredEnvWorkerUrls();
  envUrls.forEach((url, i) => {
    if (!knownUrls.has(url)) {
      dbNodes.push({
        id: `env-mini-${i + 1}`,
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

export async function selectBestWorkerNode(): Promise<WorkerNodeRecord | null> {
  const nodes = await listAllWorkerNodes();
  if (!nodes.length) return null;

  // Prefer nodes with a fresh heartbeat (< 15m), accepting_pairs=true, low RAM, and lowest active sessions
  // so dead/stale active_sessions=0 rows never starve live servers #9..#100.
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
    if (aFresh !== bFresh) return aFresh ? -1 : 1;
    return (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb);
  });

  // Live probe only top 3 fresh candidates (+ up to 2 unseeded env nodes if < 3 fresh) to minimize Vercel Fluid CPU
  const freshReady = sorted.filter((n) => {
    const hb = n.last_heartbeat_at ? new Date(n.last_heartbeat_at).getTime() : 0;
    return hb > 0 && nowMs - hb <= FRESH_MS && n.accepting_pairs !== false;
  });
  const unseededEnv = freshReady.length < 3
    ? sorted.filter((n) => n.id.startsWith('env-') && !n.last_heartbeat_at).slice(0, 2)
    : [];
  const probeSet = new Map<string, WorkerNodeRecord>();
  for (const n of [...sorted.slice(0, 3), ...unseededEnv]) {
    probeSet.set(n.base_url, n);
  }
  const probeTargets = Array.from(probeSet.values());
  const probed = await Promise.all(
    probeTargets.map(async (node) => {
      try {
        const res = await fetch(`${node.base_url.replace(/\/+$/, '')}/health`, {
          signal: AbortSignal.timeout(2500),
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

  const healthy = probed.filter((n): n is WorkerNodeRecord => Boolean(n && n.accepting_pairs && n.active_sessions < n.max_sessions && n.ram_mb < RAM_SOFT_LIMIT_MB));
  if (healthy.length > 0) {
    healthy.sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb));
    return healthy[0];
  }

  // Fallback: any online node under max_sessions even if slightly warm
  const anyOnline = probed.filter((n): n is WorkerNodeRecord => Boolean(n && n.active_sessions < n.max_sessions));
  if (anyOnline.length > 0) {
    anyOnline.sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb));
    return anyOnline[0];
  }

  return sorted[0] || nodes[0] || null;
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

  const fallbackWorkerUrl = getConfiguredEnvWorkerUrls()[0] || 'https://sigmaminibot-8fdafb0f00ef.herokuapp.com';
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
  const fallbackWorkerUrl = getConfiguredEnvWorkerUrls()[0] || 'https://sigmaminibot-8fdafb0f00ef.herokuapp.com';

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
