import { CountryInfo } from './countryCodes';

export type ClusterKind = 'mini' | 'main';
export type SessionConnStatus = 'connected' | 'connecting' | 'offline';

export interface PairedSessionNumberItem {
  phone: string;
  formattedPhone: string;
  name: string;
  status: SessionConnStatus;
  cluster: ClusterKind;
  nodeId: string;
  creatorUsername?: string;
  botName?: string;
  source: 'live' | 'supabase';
  country: CountryInfo;
}

export interface ServerSessionGroup {
  cluster: ClusterKind;
  nodeId: string;
  baseUrl: string;
  online: boolean;
  supportsFullList: boolean;
  liveActiveCount: number;
  connectingCount: number;
  pairedCount: number;
  maxSlots: number;
  ramMb: number;
  error?: string;
  numbers: PairedSessionNumberItem[];
}

export interface CountryAggregateItem {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
  realActive: number;
  totalPaired: number;
  miniActive: number;
  mainActive: number;
  miniPaired: number;
  mainPaired: number;
  sharePercent: number;
}

export interface UniqueNumberItem {
  phone: string;
  formattedPhone: string;
  name: string;
  status: SessionConnStatus;
  country: CountryInfo;
  miniActive: boolean;
  mainActive: boolean;
  clusters: ClusterKind[];
  nodes: string[];
  creatorUsername?: string;
  botName?: string;
}

export interface LiveSessionsSummary {
  combined: {
    totalServers: number;
    onlineServers: number;
    realActiveUnique: number;
    totalPairedUnique: number;
    countriesCount: number;
  };
  mini: {
    serversTotal: number;
    serversOnline: number;
    realActiveUnique: number;
    totalPairedUnique: number;
    reportedActiveSlots: number;
  };
  main: {
    serversTotal: number;
    serversOnline: number;
    realActiveUnique: number;
    totalPairedUnique: number;
  };
}

export function statusPriority(status: SessionConnStatus): number {
  if (status === 'connected') return 3;
  if (status === 'connecting') return 2;
  return 1;
}

export function aggregateClusterTelemetry(allGroupsInput: ServerSessionGroup[]): {
  summary: LiveSessionsSummary;
  countries: CountryAggregateItem[];
  sessions: ServerSessionGroup[];
  numbers: UniqueNumberItem[];
} {
  const sessions = [...allGroupsInput].sort((a, b) => {
    if (b.liveActiveCount !== a.liveActiveCount) return b.liveActiveCount - a.liveActiveCount;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return b.pairedCount - a.pairedCount;
  });

  interface UniquePhoneTracker {
    phone: string;
    formattedPhone: string;
    name: string;
    status: SessionConnStatus;
    country: CountryInfo;
    miniActive: boolean;
    mainActive: boolean;
    miniPaired: boolean;
    mainPaired: boolean;
    clusters: Set<ClusterKind>;
    nodes: Set<string>;
    creatorUsername?: string;
    botName?: string;
  }

  const uniqueByPhone = new Map<string, UniquePhoneTracker>();
  const miniActiveUniqueSet = new Set<string>();
  const mainActiveUniqueSet = new Set<string>();
  const miniPairedUniqueSet = new Set<string>();
  const mainPairedUniqueSet = new Set<string>();

  for (const grp of sessions) {
    for (const n of grp.numbers) {
      if (grp.cluster === 'mini') {
        miniPairedUniqueSet.add(n.phone);
        if (n.status === 'connected') miniActiveUniqueSet.add(n.phone);
      } else {
        mainPairedUniqueSet.add(n.phone);
        if (n.status === 'connected') mainActiveUniqueSet.add(n.phone);
      }

      const existing = uniqueByPhone.get(n.phone);
      if (!existing) {
        uniqueByPhone.set(n.phone, {
          phone: n.phone,
          formattedPhone: n.formattedPhone,
          name: n.name,
          status: n.status,
          country: n.country,
          miniActive: grp.cluster === 'mini' && n.status === 'connected',
          mainActive: grp.cluster === 'main' && n.status === 'connected',
          miniPaired: grp.cluster === 'mini',
          mainPaired: grp.cluster === 'main',
          clusters: new Set([grp.cluster]),
          nodes: new Set([grp.nodeId]),
          creatorUsername: n.creatorUsername,
          botName: n.botName
        });
      } else {
        if (statusPriority(n.status) > statusPriority(existing.status)) {
          existing.status = n.status;
        }
        if (!existing.name && n.name) existing.name = n.name;
        if (!existing.creatorUsername && n.creatorUsername) existing.creatorUsername = n.creatorUsername;
        if (!existing.botName && n.botName) existing.botName = n.botName;
        if (grp.cluster === 'mini') {
          existing.miniPaired = true;
          if (n.status === 'connected') existing.miniActive = true;
        } else {
          existing.mainPaired = true;
          if (n.status === 'connected') existing.mainActive = true;
        }
        existing.clusters.add(grp.cluster);
        existing.nodes.add(grp.nodeId);
      }
    }
  }

  const totalUniquePaired = uniqueByPhone.size;
  const totalUniqueActive = Array.from(uniqueByPhone.values()).filter((u) => u.status === 'connected').length;

  const countryMap = new Map<string, CountryAggregateItem>();
  for (const u of uniqueByPhone.values()) {
    const key = `${u.country.iso}:${u.country.dialCode}`;
    let c = countryMap.get(key);
    if (!c) {
      c = {
        iso: u.country.iso,
        name: u.country.name,
        dialCode: u.country.dialCode,
        flag: u.country.flag,
        realActive: 0,
        totalPaired: 0,
        miniActive: 0,
        mainActive: 0,
        miniPaired: 0,
        mainPaired: 0,
        sharePercent: 0
      };
      countryMap.set(key, c);
    }
    c.totalPaired += 1;
    if (u.status === 'connected') c.realActive += 1;
    if (u.miniActive) c.miniActive += 1;
    if (u.mainActive) c.mainActive += 1;
    if (u.miniPaired) c.miniPaired += 1;
    if (u.mainPaired) c.mainPaired += 1;
  }

  const denominator = totalUniqueActive > 0 ? totalUniqueActive : Math.max(1, totalUniquePaired);
  const countries = Array.from(countryMap.values())
    .map((c) => ({
      ...c,
      sharePercent: Math.round(((totalUniqueActive > 0 ? c.realActive : c.totalPaired) / denominator) * 1000) / 10
    }))
    .sort((a, b) => (b.realActive - a.realActive) || (b.totalPaired - a.totalPaired));

  const numbers: UniqueNumberItem[] = Array.from(uniqueByPhone.values())
    .map((u) => ({
      phone: u.phone,
      formattedPhone: u.formattedPhone,
      name: u.name,
      status: u.status,
      country: u.country,
      miniActive: u.miniActive,
      mainActive: u.mainActive,
      clusters: Array.from(u.clusters),
      nodes: Array.from(u.nodes),
      creatorUsername: u.creatorUsername,
      botName: u.botName
    }))
    .sort((a, b) => statusPriority(b.status) - statusPriority(a.status) || a.phone.localeCompare(b.phone));

  const miniGroups = sessions.filter((g) => g.cluster === 'mini');
  const mainGroups = sessions.filter((g) => g.cluster === 'main');
  const miniOnlineGroups = miniGroups.filter((g) => g.online && g.nodeId !== 'supabase-pool');
  const mainOnlineGroups = mainGroups.filter((g) => g.online);

  const miniHealthReportedActive = miniOnlineGroups.reduce((s, g) => s + g.liveActiveCount, 0);
  const miniHealthReportedPaired = miniOnlineGroups.reduce((s, g) => s + g.pairedCount, 0);
  const unenumeratedMiniActive = Math.max(0, miniHealthReportedActive - miniActiveUniqueSet.size);
  const unenumeratedMiniPaired = Math.max(0, miniHealthReportedPaired - miniPairedUniqueSet.size);

  return {
    summary: {
      combined: {
        totalServers: miniGroups.filter((g) => g.nodeId !== 'supabase-pool').length + mainGroups.length,
        onlineServers: miniOnlineGroups.length + mainOnlineGroups.length,
        realActiveUnique: totalUniqueActive + unenumeratedMiniActive,
        totalPairedUnique: totalUniquePaired + unenumeratedMiniPaired,
        countriesCount: countries.length
      },
      mini: {
        serversTotal: miniGroups.filter((g) => g.nodeId !== 'supabase-pool').length,
        serversOnline: miniOnlineGroups.length,
        realActiveUnique: Math.max(miniActiveUniqueSet.size, miniHealthReportedActive),
        totalPairedUnique: Math.max(miniPairedUniqueSet.size, miniHealthReportedPaired),
        reportedActiveSlots: miniHealthReportedActive
      },
      main: {
        serversTotal: mainGroups.length,
        serversOnline: mainOnlineGroups.length,
        realActiveUnique: mainActiveUniqueSet.size,
        totalPairedUnique: mainPairedUniqueSet.size
      }
    },
    countries,
    sessions,
    numbers
  };
}
