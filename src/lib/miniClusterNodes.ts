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
  { id: 'm1', label: 'Mini-Primary', url: 'https://sigmaminibot-8fdafb0f00ef.herokuapp.com' },
  { id: 'm2', label: 'Mini-1', url: 'https://sigmamd1-e9ba2ddb7952.herokuapp.com' },
  { id: 'm3', label: 'Mini-2', url: 'https://sigmamd2-dac52d0ec315.herokuapp.com' },
  { id: 'm4', label: 'Mini-3', url: 'https://sigmamd3-742ea8059ac5.herokuapp.com' },
  { id: 'm5', label: 'Mini-4', url: 'https://sigmamd4-3210191dd5b7.herokuapp.com' },
  { id: 'm6', label: 'Mini-5', url: 'https://sigmamd5-eeb628662210.herokuapp.com' },
  { id: 'm7', label: 'Mini-6', url: 'https://sigmamd6-d1980316af94.herokuapp.com' },
  { id: 'm8', label: 'Mini-7', url: 'https://sigmamd7-ac6c1ce80134.herokuapp.com' },
  { id: 'm9', label: 'Mini-8', url: 'https://sigmamd8-5a26c622514b.herokuapp.com' },
  { id: 'm10', label: 'Mini-9', url: 'https://saqibmd9-ce63fbf0652a.herokuapp.com' },
  { id: 'm11', label: 'Mini-10', url: 'https://saqibmd10-576e7bfc2db7.herokuapp.com' },
  { id: 'm12', label: 'Mini-11', url: 'https://sigmamd11-da6327734ba1.herokuapp.com' },
  { id: 'm13', label: 'Mini-12', url: 'https://sihmdmd12-f8ea58cbb097.herokuapp.com' },
  { id: 'm14', label: 'Mini-13', url: 'https://sigmamd13-2486f545961f.herokuapp.com' },
  { id: 'm15', label: 'Mini-14', url: 'https://sigmmd14-8543a0648b86.herokuapp.com' },
  { id: 'm16', label: 'Mini-15', url: 'https://saqibmd15-628cabe638c0.herokuapp.com' },
  { id: 'm17', label: 'Mini-16', url: 'https://sigmamd16-c00d15ff8c04.herokuapp.com' },
  { id: 'm18', label: 'Mini-17', url: 'https://sigmamd17-84dcd8aa20f4.herokuapp.com' },
  { id: 'm19', label: 'Mini-18', url: 'https://sigmamd18-f07152e853b0.herokuapp.com' },
  { id: 'm20', label: 'Mini-19', url: 'https://sigmamd19-d0a4e0873c5a.herokuapp.com' },
  { id: 'm21', label: 'Mini-20', url: 'https://sigmamd20-a30563efa030.herokuapp.com' },
  { id: 'm22', label: 'Mini-21', url: 'https://sigmamd21-1624ab74c49d.herokuapp.com' },
  { id: 'm23', label: 'Mini-22', url: 'https://sigmamd22-06b51f5e22f3.herokuapp.com' },
  { id: 'm24', label: 'Mini-23', url: 'https://sigmamd23-a0cf0f49bfe6.herokuapp.com' },
  { id: 'm25', label: 'Mini-24', url: 'https://sigmamd24-df0e0cd41a90.herokuapp.com' },
  { id: 'm26', label: 'Mini-26', url: 'https://sigmamd26-8fbba774768e.herokuapp.com' },
  { id: 'm27', label: 'Mini-28', url: 'https://sigdmamd28-bfcf8eb47785.herokuapp.com' },
  { id: 'm28', label: 'Mini-29', url: 'https://sigmamd29-342173701de1.herokuapp.com' },
  { id: 'm29', label: 'Mini-31', url: 'https://sigmamd31-123bd320243d.herokuapp.com' },
  { id: 'm30', label: 'Mini-32', url: 'https://sigmamd32-79bf05309902.herokuapp.com' },
  { id: 'm31', label: 'Mini-33', url: 'https://sigmamd33-b2b8ac742fde.herokuapp.com' },
  { id: 'm32', label: 'Mini-34', url: 'https://sigmamd34-1a7d6d9adc67.herokuapp.com' },
  { id: 'm33', label: 'Mini-35', url: 'https://sigmamd35-ccd293d26124.herokuapp.com' },
  { id: 'm34', label: 'Mini-36', url: 'https://sigmamd36-5d667dc537b4.herokuapp.com' },
  { id: 'm35', label: 'Mini-37', url: 'https://sigmamd37-0d3b69534d8f.herokuapp.com' },
  { id: 'm36', label: 'Mini-38', url: 'https://sigmamd38-17bd7878d5bc.herokuapp.com' },
  { id: 'm37', label: 'Mini-39', url: 'https://sigmamd39-54eb87ce8621.herokuapp.com' },
  { id: 'm38', label: 'Mini-40', url: 'https://sigmamd40-77197bfe2b35.herokuapp.com' },
  { id: 'm39', label: 'Mini-41', url: 'https://sigmamd41-dfd45b8b4c7d.herokuapp.com' },
  { id: 'm40', label: 'Mini-42', url: 'https://sigmamd42-13c05d5afc0d.herokuapp.com' },
  { id: 'm41', label: 'Mini-43', url: 'https://sigmamd43-356352989436.herokuapp.com' },
  { id: 'm42', label: 'Mini-44', url: 'https://sigmamd44-431f0bd71f44.herokuapp.com' },
  { id: 'm43', label: 'Mini-45', url: 'https://sigmamd45-a1e9b0757f35.herokuapp.com' },
  { id: 'm44', label: 'Mini-46', url: 'https://sigmamd46-18b99224a47a.herokuapp.com' },
  { id: 'm45', label: 'Mini-47', url: 'https://sigmamd47-fb9e6d519a8a.herokuapp.com' },
  { id: 'm46', label: 'Mini-48', url: 'https://sigmamd48-b45b068f427e.herokuapp.com' },
  { id: 'm47', label: 'Mini-49', url: 'https://sigmamd49-f714511a36d2.herokuapp.com' },
  { id: 'm48', label: 'Mini-50', url: 'https://sigmamd50-06dc42b24bb8.herokuapp.com' },
  { id: 'm49', label: 'Mini-51', url: 'https://sigmamd51-984ec2d4aaf1.herokuapp.com' },
  { id: 'm50', label: 'Mini-52', url: 'https://sigmamd52-f7865344e529.herokuapp.com' },
  { id: 'm51', label: 'Mini-53', url: 'https://sigmamd53-65fe9c5ee9d2.herokuapp.com' },
  { id: 'm52', label: 'Mini-54', url: 'https://sigmamd54-3adc32316bf4.herokuapp.com' },
  { id: 'm53', label: 'Mini-55', url: 'https://sigmamd55-27e211c997e6.herokuapp.com' },
  { id: 'm54', label: 'Mini-56', url: 'https://sigmamd56-7e251e0f1b37.herokuapp.com' },
  { id: 'm55', label: 'Mini-57', url: 'https://sigmamd57-f27de90cd113.herokuapp.com' },
  { id: 'm56', label: 'Mini-58', url: 'https://sigmamd58-cc09f9c83439.herokuapp.com' },
  { id: 'm57', label: 'Mini-59', url: 'https://sigmamd59-c7133d7086ff.herokuapp.com' },
  { id: 'm58', label: 'Mini-60', url: 'https://sigmamd60-1746f6049147.herokuapp.com' },
  { id: 'm59', label: 'Mini-61', url: 'https://sigmamd61-aaa1aa4527f6.herokuapp.com' },
  { id: 'm60', label: 'Mini-62', url: 'https://sigmamd62-64e76cc30b0b.herokuapp.com' },
  { id: 'm61', label: 'Mini-63', url: 'https://sigmamd63-b010115edca4.herokuapp.com' },
  { id: 'm62', label: 'Mini-64', url: 'https://sigmamd64-93133b9588ee.herokuapp.com' },
  { id: 'm63', label: 'Mini-65', url: 'https://sigmamd65-513396346c4e.herokuapp.com' },
  { id: 'm64', label: 'Mini-66', url: 'https://sigmamd66-7b94c0539741.herokuapp.com' },
  { id: 'm65', label: 'Mini-67', url: 'https://sigmamd67-4f50f82a3fd4.herokuapp.com' },
  { id: 'm66', label: 'Mini-68', url: 'https://sigmamd68-6816e1221d4d.herokuapp.com' },
  { id: 'm67', label: 'Mini-69', url: 'https://sigmamd69-1d5853f024c4.herokuapp.com' },
  { id: 'm68', label: 'Mini-70', url: 'https://sigmamd70-4154ec3e8689.herokuapp.com' },
  { id: 'm69', label: 'Mini-71', url: 'https://sigmamd71-cf999c1c8433.herokuapp.com' },
  { id: 'm70', label: 'Mini-72', url: 'https://sigmamd72-82238b21833d.herokuapp.com' },
  { id: 'm71', label: 'Mini-73', url: 'https://sigmamd73-c0e11a9200b5.herokuapp.com' },
  { id: 'm72', label: 'Mini-74', url: 'https://sigmamd74-98481a8e11e7.herokuapp.com' },
  { id: 'm73', label: 'Mini-75', url: 'https://sigmamd75-867a657849c4.herokuapp.com' },
  { id: 'm74', label: 'Mini-76', url: 'https://sigmamd76-46d3ed79badd.herokuapp.com' },
  { id: 'm75', label: 'Mini-30', url: 'https://sigmamd30-90fc78e870f0.herokuapp.com' },
  { id: 'm76', label: 'Mini-77', url: 'https://sigmamd77-9b3548e6f658.herokuapp.com' },
  { id: 'm77', label: 'Mini-78', url: 'https://sigmamd78-66854bfed41d.herokuapp.com' },
  { id: 'm78', label: 'Mini-79', url: 'https://sigmamd79-074224addbaf.herokuapp.com' },
  { id: 'm79', label: 'Mini-80', url: 'https://sigmamd80-ec69caf44b20.herokuapp.com' },
  { id: 'm80', label: 'Mini-81', url: 'https://sigmamd81-68b92dba5fa9.herokuapp.com' },
  { id: 'm81', label: 'Mini-82', url: 'https://sigmamd82-720c1287bbf4.herokuapp.com' }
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
