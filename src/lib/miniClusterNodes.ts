export interface MiniClusterNode {
  id: string;
  name: string;
  short: string;
  url: string;
  type: 'Heroku';
  online: boolean;
  active: number;
  maxSessions: number;
  mem: number;
  ping: number | null;
  acceptingPairs?: boolean;
}

const RAW_MINI_NODE_ENTRIES: Array<{ id: string; label: string; url: string }> = [
  { id: 'm1', label: 'Mini-1', url: 'https://saqib-mini-1-3a919f476575.herokuapp.com' },
  { id: 'm2', label: 'Mini-2', url: 'https://saqib-mini-2-6449ffb53a04.herokuapp.com' },
  { id: 'm3', label: 'Mini-3', url: 'https://saqib-mini-3-c540db8ae8f4.herokuapp.com' },
  { id: 'm4', label: 'Mini-4', url: 'https://saqib-mini-4-0e8047646612.herokuapp.com' },
  { id: 'm5', label: 'Mini-5', url: 'https://saqib-mini-5-84b97d038858.herokuapp.com' },
  { id: 'm6', label: 'Mini-6', url: 'https://saqib-mini-6-930ca575b43a.herokuapp.com' },
  { id: 'm7', label: 'Mini-7', url: 'https://saqib-mini-7-313ddcd8cf99.herokuapp.com' },
  { id: 'm8', label: 'Mini-8', url: 'https://saqib-mini-8-75014adacb2a.herokuapp.com' },
  { id: 'm9', label: 'Mini-9', url: 'https://saqib-mini-9-ef0692a2d78d.herokuapp.com' },
  { id: 'm10', label: 'Mini-10', url: 'https://saqib-mini-10-1ea9f9e292e3.herokuapp.com' },
  { id: 'm11', label: 'Mini-11', url: 'https://saqib-mini-11-6e3172329dff.herokuapp.com' },
  { id: 'm12', label: 'Mini-12', url: 'https://saqib-mini-12-40af462c9eb4.herokuapp.com' },
  { id: 'm13', label: 'Mini-13', url: 'https://saqib-mini-13-077bba38e565.herokuapp.com' },
  { id: 'm14', label: 'Mini-14', url: 'https://saqib-mini-14-111844f3f29b.herokuapp.com' },
  { id: 'm15', label: 'Mini-15', url: 'https://saqib-mini-15-ea36a368d247.herokuapp.com' },
  { id: 'm16', label: 'Mini-16', url: 'https://saqib-mini-16-f351f27b05ef.herokuapp.com' },
  { id: 'm17', label: 'Mini-17', url: 'https://saqib-mini-17-41bec4786ff6.herokuapp.com' },
  { id: 'm18', label: 'Mini-18', url: 'https://saqib-mini-18-cb7f4d01d40c.herokuapp.com' },
  { id: 'm19', label: 'Mini-19', url: 'https://saqib-mini-19-c4f4c85ab670.herokuapp.com' },
  { id: 'm20', label: 'Mini-20', url: 'https://saqib-mini-20-e4326e6fba71.herokuapp.com' }
];

export const MINI_CLUSTER_CONFIG: Record<string, MiniClusterNode> = Object.fromEntries(
  RAW_MINI_NODE_ENTRIES.map((entry, idx) => [
    entry.id,
    {
      id: entry.id,
      name: `${entry.label} (Mini Server ${idx + 1})`,
      short: entry.label,
      url: entry.url,
      type: 'Heroku' as const,
      online: true,
      active: 0,
      maxSessions: 40,
      mem: 0,
      ping: null
    }
  ])
);

export const MINI_CLUSTER_URLS: string[] = RAW_MINI_NODE_ENTRIES.map((e) => e.url);

export function normalizeMiniNodeUrl(raw: unknown): string {
  return String(raw || '').trim().replace(/\/+$/, '');
}

const MINI_URL_SET = new Set(MINI_CLUSTER_URLS);

/** Strictly allowlists only configured Mini Bot worker URLs to prevent SSRF. */
export function resolveAllowedMiniNodeUrl(raw: unknown): string | null {
  const clean = normalizeMiniNodeUrl(raw);
  if (!clean) return null;
  if (MINI_URL_SET.has(clean)) return clean;
  const byId = MINI_CLUSTER_CONFIG[clean];
  return byId ? byId.url : null;
}
