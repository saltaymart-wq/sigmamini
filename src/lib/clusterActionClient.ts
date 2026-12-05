import crypto from 'crypto';
import {
  getConfiguredEnvWorkerUrls,
  getConfiguredMainNodes,
  listAllWorkerNodes
} from './clusterScheduler';
import { fetchWithClusterSecretFallback } from './security';

export type ClusterScope = 'all' | 'mini' | 'main';

export interface NodeTarget {
  cluster: 'mini' | 'main';
  nodeId: string;
  baseUrl: string;
}

export function canonicalClusterUrl(rawUrl: string): string {
  let clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/^http:\/\/[^/]*\.herokuapp\.com$/i.test(clean)) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

export function deriveClusterSlug(baseUrl: string, id?: string): string {
  if (id && !id.startsWith('unidentified-') && !id.startsWith('w-')) return id.slice(0, 48);
  try {
    return new URL(baseUrl).hostname.split('.')[0].slice(0, 48);
  } catch {
    return baseUrl.slice(0, 48);
  }
}

export async function getAllowedClusterNodes(): Promise<{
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
    const u = canonicalClusterUrl(w.base_url);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'mini', nodeId: deriveClusterSlug(u, w.id), baseUrl: u };
    byUrl.set(u, item);
    mini.push(item);
  }

  for (const raw of envMini) {
    const u = canonicalClusterUrl(raw);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'mini', nodeId: deriveClusterSlug(u), baseUrl: u };
    byUrl.set(u, item);
    mini.push(item);
  }

  for (const raw of mainUrls) {
    const u = canonicalClusterUrl(raw);
    if (!u || byUrl.has(u)) continue;
    const item: NodeTarget = { cluster: 'main', nodeId: deriveClusterSlug(u), baseUrl: u };
    byUrl.set(u, item);
    main.push(item);
  }

  return { all: [...mini, ...main], mini, main, byUrl };
}

export async function postClusterAction(
  baseUrl: string,
  action: string,
  payload: Record<string, unknown>,
  timeoutMs = 15000
): Promise<{ ok: boolean; status?: number; data: Record<string, unknown> | null }> {
  try {
    const res = await fetchWithClusterSecretFallback(`${baseUrl}/api/cluster-action`, (secret) => ({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cluster-secret': secret
      },
      body: JSON.stringify({
        action,
        secret,
        fromNode: 'master-portal',
        payload,
        timestamp: Date.now()
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store'
    }));

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, data: null };
  }
}

export function parseChannelInput(rawInput: unknown): {
  jid: string | null;
  code: string | null;
  serverId: string | null;
  canonicalLink: string;
} {
  const raw = String(rawInput || '').trim();
  if (!raw) return { jid: null, code: null, serverId: null, canonicalLink: '' };

  if (/^\d{8,}@newsletter$/i.test(raw)) {
    return { jid: raw.toLowerCase(), code: null, serverId: null, canonicalLink: '' };
  }

  // Channel post link: https://whatsapp.com/channel/<code>/<serverId>
  const postMatch = raw.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{10,40})\/(\d+)/i);
  if (postMatch) {
    return {
      jid: null,
      code: postMatch[1],
      serverId: postMatch[2],
      canonicalLink: `https://whatsapp.com/channel/${postMatch[1]}`
    };
  }

  const linkMatch = raw.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{10,40})/i);
  if (linkMatch) {
    return {
      jid: null,
      code: linkMatch[1],
      serverId: null,
      canonicalLink: `https://whatsapp.com/channel/${linkMatch[1]}`
    };
  }

  if (/^[A-Za-z0-9_-]{10,40}$/.test(raw)) {
    return {
      jid: null,
      code: raw,
      serverId: null,
      canonicalLink: `https://whatsapp.com/channel/${raw}`
    };
  }

  return { jid: null, code: null, serverId: null, canonicalLink: '' };
}

export function parseGroupInviteCode(rawInput: unknown): string {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';
  const m = raw.match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{10,40})/i);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{10,40}$/.test(raw)) return raw;
  return '';
}

export async function resolveChannelAcrossCluster(
  nodes: NodeTarget[],
  rawInput: string
): Promise<{ jid: string | null; name: string; code: string | null; serverId: string | null; canonicalLink: string }> {
  const parsed = parseChannelInput(rawInput);
  if (parsed.jid) {
    return {
      jid: parsed.jid,
      name: 'WhatsApp Channel',
      code: parsed.code,
      serverId: parsed.serverId,
      canonicalLink: parsed.canonicalLink
    };
  }
  if (!parsed.code) {
    return { jid: null, name: '', code: null, serverId: parsed.serverId, canonicalLink: '' };
  }

  // Query top Main + Mini nodes in parallel waves to resolve invite code -> numeric @newsletter JID
  const samplePool = nodes.slice(0, 30);
  for (let i = 0; i < samplePool.length; i += 10) {
    const batch = samplePool.slice(i, i + 10);
    const resolved = await Promise.any(
      batch.map(async (node) => {
        const r = await postClusterAction(
          node.baseUrl,
          'resolve_channel',
          { code: parsed.code, noRelay: true },
          6500
        );
        const jid = r.data?.jid ? String(r.data.jid).trim() : '';
        if (r.ok && /^\d+@newsletter$/i.test(jid)) {
          return {
            jid: jid.toLowerCase(),
            name: String(r.data?.name || 'WhatsApp Channel'),
            code: parsed.code,
            serverId: parsed.serverId,
            canonicalLink: parsed.canonicalLink
          };
        }
        throw new Error('unresolved');
      })
    ).catch(() => null);

    if (resolved) return resolved;
  }

  return {
    jid: null,
    name: 'WhatsApp Channel',
    code: parsed.code,
    serverId: parsed.serverId,
    canonicalLink: parsed.canonicalLink
  };
}

export async function dispatchClusterBatchAction(
  nodes: NodeTarget[],
  action: string,
  payloadBuilder: (node: NodeTarget, idx: number) => Record<string, unknown>,
  options?: { batchSize?: number; timeoutMs?: number; maxDurationMs?: number }
): Promise<Array<{ node: NodeTarget; ok: boolean; data: Record<string, unknown> | null }>> {
  const batchSize = options?.batchSize || 20;
  const timeoutMs = options?.timeoutMs || 18000;
  const maxDurationMs = options?.maxDurationMs || 48000;
  const startedAt = Date.now();

  const out: Array<{ node: NodeTarget; ok: boolean; data: Record<string, unknown> | null }> = [];
  for (let i = 0; i < nodes.length; i += batchSize) {
    if (Date.now() - startedAt > maxDurationMs) break;
    const batch = nodes.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (node, offset) => {
        const res = await postClusterAction(node.baseUrl, action, payloadBuilder(node, i + offset), timeoutMs);
        return { node, ok: Boolean(res.ok && res.data), data: res.data };
      })
    );
    out.push(...settled);
  }
  return out;
}

export function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}
