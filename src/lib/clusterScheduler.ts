import { getSupabaseAdmin } from './supabaseClients';
import { isSafeHttpUrl } from './security';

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
    .order('active_sessions', { ascending: true });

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

  // Live probe top 8 least-loaded nodes in parallel so stale heartbeats never misroute
  const probeTargets = nodes.slice(0, 8);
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

  return nodes[0] || null;
}

export async function notifyWorkersRefreshTenant(creatorId: string): Promise<void> {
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
        body: JSON.stringify({ creatorId, secret }),
        signal: AbortSignal.timeout(4500)
      })
    )
  );
}
