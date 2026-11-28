import { getSupabaseAdmin } from './supabaseClients';
import { isSafeHttpUrl } from './security';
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

export function getConfiguredEnvWorkerUrls(): string[] {
  const raw = process.env.MINI_WORKER_NODES || 'https://sigmaminibot-8fdafb0f00ef.herokuapp.com';
  return raw
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => isSafeHttpUrl(u));
}

export function getConfiguredMainNodes(): string[] {
  const raw = process.env.MAIN_BOT_NODES ||
    'https://saqib-bot-v1-d3ecc6f0292e.herokuapp.com,https://saqib-bot-s2-1cceb03e9698.herokuapp.com,https://saqibbot3-bb2b46aa1cb4.herokuapp.com,https://saqibot4-1469f73b3d77.herokuapp.com,https://saqibbot5-5ffa090fe31f.herokuapp.com,https://saqibot6-061b6d17645d.herokuapp.com,https://saqibot17-a471970ef223.herokuapp.com,https://saqibot20-317bb68e4db0.herokuapp.com,https://saqibot25-46c4cf949a77.herokuapp.com,https://saqibot30-e89854c3fef2.herokuapp.com,https://saqibot35-b5a65594dc78.herokuapp.com,https://saqibot40-d19a79bf6170.herokuapp.com';
  return raw
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => isSafeHttpUrl(u));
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
  const FRESH_MS = 15 * 60 * 1000;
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

  // Live probe top 12 candidates in parallel so stale heartbeats never misroute
  const probeTargets = sorted.slice(0, 12);
  const probed = await Promise.all(
    probeTargets.map(async (node) => {
      try {
        const res = await fetch(`${node.base_url.replace(/\/+$/, '')}/health`, {
          signal: AbortSignal.timeout(3500),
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
  const secret = process.env.CLUSTER_SECRET || '';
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
      fetch(`${String(w.base_url).replace(/\/+$/, '')}/internal/refresh-tenant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cluster-secret': secret
        },
        body: JSON.stringify({ creatorId, secret, ...(tenantConfig ? { tenantConfig } : {}) }),
        signal: AbortSignal.timeout(4500)
      })
    )
  );
}

export const STRICT_MAX_BOTS_PER_CREATOR = 8;

export function getEffectiveCreatorQuota(creator: {
  plan?: string | null;
  max_pairs?: number | null;
  verified_referrals_count?: number | null;
  is_suspended?: boolean | null;
}) {
  if (creator?.is_suspended) {
    return { isPro: false, maxPairs: 0 };
  }
  const refs = Number(creator?.verified_referrals_count || 0);
  const isPro = creator?.plan === 'pro' || refs >= 15;
  const minQuota = isPro ? STRICT_MAX_BOTS_PER_CREATOR : 1;
  const maxPairs = Math.min(STRICT_MAX_BOTS_PER_CREATOR, Math.max(minQuota, Number(creator?.max_pairs || 0)));
  return { isPro, maxPairs };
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
 */
export async function reconcileCreatorBotInstances(creatorId: string): Promise<ReconciledBotRow[]> {
  const admin = getSupabaseAdmin();

  const stalePairingCutoff = new Date(Date.now() - 75 * 1000).toISOString();
  await admin
    .from('bot_instances')
    .delete()
    .eq('creator_id', creatorId)
    .eq('status', 'pairing')
    .lt('updated_at', stalePairingCutoff);

  const { data: rows } = await admin
    .from('bot_instances')
    .select('id, phone_number, worker_node_id, status, updated_at')
    .eq('creator_id', creatorId)
    .in('status', ['pairing', 'connected']);

  const bots = (rows || []) as ReconciledBotRow[];
  const secret = process.env.CLUSTER_SECRET || '';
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
        const res = await fetch(`${baseUrl}/internal/check-sessions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cluster-secret': secret
          },
          body: JSON.stringify({
            secret,
            phones: groupBots.map((b) => decryptPhone(b.phone_number))
          }),
          signal: AbortSignal.timeout(2200),
          cache: 'no-store'
        });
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
  const secret = process.env.CLUSTER_SECRET || '';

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
      return fetch(`${baseUrl}/internal/session-disconnect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cluster-secret': secret
        },
        body: JSON.stringify({ secret, phone: plainPhone }),
        signal: AbortSignal.timeout(4500)
      });
    })
  );
}
