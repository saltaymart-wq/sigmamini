'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Globe,
  Layers,
  Phone,
  Radio,
  RefreshCw,
  Search,
  Server,
  Smartphone,
  Users,
  AlertCircle
} from 'lucide-react';
import {
  aggregateClusterTelemetry,
  CountryAggregateItem,
  LiveSessionsSummary,
  ServerSessionGroup,
  UniqueNumberItem
} from '@/lib/liveSessionsAggregator';
import { apiUrl } from '@/lib/clientHelpers';

interface LiveSessionsPayload {
  success: boolean;
  error?: string;
  fetchedAt: string;
  summary: LiveSessionsSummary;
  countries: CountryAggregateItem[];
  sessions: ServerSessionGroup[];
  numbers: UniqueNumberItem[];
}

interface LiveSessionsCountryPanelProps {
  getAuthHeaders: (includeJson?: boolean) => Promise<Record<string, string>>;
}

export default function LiveSessionsCountryPanel({ getAuthHeaders }: LiveSessionsCountryPanelProps) {
  const [loading, setLoading] = useState(true);
  const [scanStage, setScanStage] = useState('');
  const [error, setError] = useState('');
  const [data, setData] = useState<LiveSessionsPayload | null>(null);

  const [clusterFilter, setClusterFilter] = useState<'all' | 'mini' | 'main'>('all');
  const [viewMode, setViewMode] = useState<'servers' | 'numbers'>('servers');
  const [onlineOnly, setOnlineOnly] = useState<boolean>(true);
  const [hideEmptyServers, setHideEmptyServers] = useState<boolean>(true);
  const [selectedCountryKey, setSelectedCountryKey] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string>('');

  const loadLiveTelemetry = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getAuthHeaders(false);

      // Step 1: Scan Mini cluster first (fast, ~3-5s) so results appear right away
      setScanStage('Scanning Mini Cluster...');
      const miniRes = await fetch(apiUrl('/api/admin/live-sessions?cluster=mini'), {
        headers,
        cache: 'no-store'
      });
      const miniJson = (await miniRes.json().catch(() => null)) as LiveSessionsPayload | null;
      if (!miniRes.ok || !miniJson?.success) {
        throw new Error(miniJson?.error || 'Failed to fetch Mini cluster data.');
      }

      const miniGroups = miniJson.sessions || [];
      setData({
        success: true,
        fetchedAt: miniJson.fetchedAt,
        ...aggregateClusterTelemetry(miniGroups)
      });

      // Step 2: Scan Main cluster cleanly without socket contention across all ~49 nodes
      setScanStage('Scanning Main Cluster...');
      const mainRes = await fetch(apiUrl('/api/admin/live-sessions?cluster=main'), {
        headers,
        cache: 'no-store'
      });
      const mainJson = (await mainRes.json().catch(() => null)) as LiveSessionsPayload | null;
      if (!mainRes.ok || !mainJson?.success) {
        throw new Error(mainJson?.error || 'Failed to fetch Main cluster data.');
      }

      const mergedGroups = [...miniGroups, ...(mainJson.sessions || [])];
      setData({
        success: true,
        fetchedAt: mainJson.fetchedAt || new Date().toISOString(),
        ...aggregateClusterTelemetry(mergedGroups)
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to sync Mini & Main clusters.');
    } finally {
      setScanStage('');
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void loadLiveTelemetry();
  }, [loadLiveTelemetry]);

  function copyList(text: string, id: string) {
    if (!text || typeof navigator === 'undefined') return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1800);
    }).catch(() => {});
  }

  const miniNeedsUpgrade = useMemo(() => {
    if (!data?.sessions) return false;
    return data.sessions.some(
      (s) => s.cluster === 'mini' && s.online && !s.supportsFullList && s.liveActiveCount > 0 && s.numbers.length < s.liveActiveCount
    );
  }, [data]);

  const filteredCountries = useMemo(() => {
    if (!data?.countries) return [];
    return data.countries.filter((c) => {
      if (clusterFilter === 'mini') return c.miniPaired > 0 || c.miniActive > 0;
      if (clusterFilter === 'main') return c.mainPaired > 0 || c.mainActive > 0;
      return true;
    });
  }, [data, clusterFilter]);

  const filteredServers = useMemo(() => {
    if (!data?.sessions) return [];
    const q = searchQuery.toLowerCase().trim();

    return data.sessions
      .filter((s) => {
        if (clusterFilter !== 'all' && s.cluster !== clusterFilter) return false;
        if (hideEmptyServers && s.numbers.length === 0 && s.liveActiveCount === 0) return false;
        return true;
      })
      .map((s) => {
        const nums = s.numbers.filter((n) => {
          if (onlineOnly && n.status !== 'connected') return false;
          if (selectedCountryKey && `${n.country.iso}:${n.country.dialCode}` !== selectedCountryKey) return false;
          if (q) {
            return (
              n.phone.includes(q) ||
              n.formattedPhone.includes(q) ||
              n.name.toLowerCase().includes(q) ||
              n.country.name.toLowerCase().includes(q) ||
              s.nodeId.toLowerCase().includes(q) ||
              (n.creatorUsername && n.creatorUsername.toLowerCase().includes(q)) ||
              (n.botName && n.botName.toLowerCase().includes(q))
            );
          }
          return true;
        });

        return { ...s, filteredNumbers: nums };
      })
      .filter((s) => {
        if (selectedCountryKey || q) {
          return s.filteredNumbers.length > 0 || (q && s.nodeId.toLowerCase().includes(q) && !selectedCountryKey);
        }
        if (hideEmptyServers && onlineOnly) {
          return s.filteredNumbers.length > 0 || (!s.supportsFullList && s.liveActiveCount > 0);
        }
        return true;
      });
  }, [data, clusterFilter, hideEmptyServers, onlineOnly, selectedCountryKey, searchQuery]);

  const filteredUniqueNumbers = useMemo(() => {
    if (!data?.numbers) return [];
    const q = searchQuery.toLowerCase().trim();
    return data.numbers.filter((n) => {
      if (clusterFilter === 'mini' && !n.clusters.includes('mini')) return false;
      if (clusterFilter === 'main' && !n.clusters.includes('main')) return false;
      if (onlineOnly) {
        if (clusterFilter === 'mini' && !n.miniActive) return false;
        else if (clusterFilter === 'main' && !n.mainActive) return false;
        else if (clusterFilter === 'all' && n.status !== 'connected') return false;
      }
      if (selectedCountryKey && `${n.country.iso}:${n.country.dialCode}` !== selectedCountryKey) return false;
      if (q) {
        return (
          n.phone.includes(q) ||
          n.formattedPhone.includes(q) ||
          n.name.toLowerCase().includes(q) ||
          n.country.name.toLowerCase().includes(q) ||
          n.nodes.some((node) => node.toLowerCase().includes(q)) ||
          (n.creatorUsername && n.creatorUsername.toLowerCase().includes(q)) ||
          (n.botName && n.botName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [data, clusterFilter, onlineOnly, selectedCountryKey, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Header / Live Sync Bar */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl frosted-mint-card flex items-center justify-center text-[#0b8d70]">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#141d30]">
                Live Mini &amp; Main Sessions · Country &amp; Paired Numbers
              </h2>
              <p className="text-xs text-[#5c708e]">
                Har session server par paired WhatsApp numbers aur har country ke real active members live dekhein.
                {data?.fetchedAt ? ` · Updated: ${new Date(data.fetchedAt).toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadLiveTelemetry()}
            disabled={loading}
            className="cta-liquid-btn h-10 px-4 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? (scanStage || 'Scanning Servers...') : 'Sync Live Mini & Main'}</span>
          </button>
        </div>

        {error && (
          <div className="frosted-blush-card rounded-2xl p-3 text-xs font-bold text-rose-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {miniNeedsUpgrade && (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3 text-[11px] font-semibold text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Kuch Mini Bot worker servers abhi `/health` par active count dikha rahe hain lekin unpar `/api/sessions` update deploy hona baqi hai (direct `.pair`/pool numbers dikhane ke liye `mini-bot` push karein; Supabase paired bots upar show ho rahe hain).
            </span>
          </div>
        )}

        {/* Cluster Live Summary Cards — Sleek Cyber Obsidian + Emerald/Sky Style */}
        <div className="rounded-[24px] bg-[#070d18] text-white p-4 sm:p-5 border border-slate-800/90 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse" />
              <span className="text-xs font-black tracking-wider uppercase text-slate-100">
                SIGMA MD LIVE CLUSTER TELEMETRY
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                {data?.summary.combined.onlineServers ?? 0}/{data?.summary.combined.totalServers ?? 0} Online · {data?.summary.combined.realActiveUnique ?? 0} Active
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              {data?.summary.combined.countriesCount ?? 0} Active Countries · {data?.summary.combined.totalPairedUnique ?? 0} Total Paired
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Combined */}
            <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-950/60 via-slate-900/90 to-sky-950/50 border border-emerald-400/40 shadow-inner space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  <Layers className="w-3.5 h-3.5" />
                  COMBINED (MINI + MAIN)
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 tabular-nums">
                  {data?.summary.combined.onlineServers ?? 0}/{data?.summary.combined.totalServers ?? 0} Live
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <div>
                  <p className="text-3xl font-black text-white tabular-nums">
                    {loading && !data ? '...' : (data?.summary.combined.realActiveUnique ?? 0)}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-300">Real Active Users</p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-lg font-extrabold text-slate-200 tabular-nums">
                    {data?.summary.combined.totalPairedUnique ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    Paired · {data?.summary.combined.countriesCount ?? 0} Countries
                  </p>
                </div>
              </div>
            </div>

            {/* Main Cluster */}
            <div className="rounded-2xl p-4 bg-gradient-to-br from-teal-950/50 via-slate-900/90 to-emerald-950/40 border border-teal-400/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
                  <Radio className="w-3.5 h-3.5" />
                  {data?.summary.main.serversTotal ?? 49}-NODE MAIN CLUSTER
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 tabular-nums">
                  {data?.summary.main.serversOnline ?? 0}/{data?.summary.main.serversTotal ?? 49} Online
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <div>
                  <p className="text-3xl font-black text-emerald-400 tabular-nums">
                    {loading && !data ? '...' : (data?.summary.main.realActiveUnique ?? 0)}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-300">Main Real Active</p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-lg font-extrabold text-slate-200 tabular-nums">
                    {data?.summary.main.totalPairedUnique ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">Main Paired Total</p>
                </div>
              </div>
            </div>

            {/* Mini Cluster */}
            <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-950/60 via-slate-900/90 to-indigo-950/40 border border-sky-400/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                  <Smartphone className="w-3.5 h-3.5" />
                  {data?.summary.mini.serversTotal ?? 74}-NODE MINI CLUSTER
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 tabular-nums">
                  {data?.summary.mini.serversOnline ?? 0}/{data?.summary.mini.serversTotal ?? 74} Online
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <div>
                  <p className="text-3xl font-black text-sky-400 tabular-nums">
                    {loading && !data ? '...' : (data?.summary.mini.realActiveUnique ?? 0)}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-300">Mini Real Active</p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-lg font-extrabold text-slate-200 tabular-nums">
                    {data?.summary.mini.totalPairedUnique ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">
                    /{((data?.summary.mini.serversTotal ?? 74) * 40)} Slots
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Country Breakdown */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#226bff]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#141d30]">
              Country-Wise Members ({filteredCountries.length} Countries)
            </h3>
          </div>
          {selectedCountryKey && (
            <button
              type="button"
              onClick={() => setSelectedCountryKey('')}
              className="frosted-blush-card px-3 py-1 rounded-full text-[11px] font-bold text-rose-600 cursor-pointer hover:opacity-85"
            >
              Clear Country Filter ✕
            </button>
          )}
        </div>

        {loading && !data ? (
          <p className="text-xs text-[#5c708e] py-4">Scanning live Mini &amp; Main servers...</p>
        ) : filteredCountries.length === 0 ? (
          <p className="text-xs text-[#5c708e] py-4">Koi paired numbers detect nahi huay.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {filteredCountries.map((c) => {
              const key = `${c.iso}:${c.dialCode}`;
              const isSelected = selectedCountryKey === key;
              const activeVal =
                clusterFilter === 'mini'
                  ? c.miniActive
                  : clusterFilter === 'main'
                  ? c.mainActive
                  : c.realActive;
              const pairedVal =
                clusterFilter === 'mini'
                  ? c.miniPaired
                  : clusterFilter === 'main'
                  ? c.mainPaired
                  : c.totalPaired;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedCountryKey((prev) => (prev === key ? '' : key))}
                  className={`text-left rounded-2xl p-3 transition cursor-pointer border ${
                    isSelected
                      ? 'frosted-mint-card border-[#0ec89c] ring-2 ring-[#0ec89c]/30'
                      : 'glass-subpanel border-white/70 hover:bg-white/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl leading-none shrink-0">{c.flag}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#141d30] truncate">{c.name}</p>
                        <p className="text-[10px] font-mono text-[#5c708e]">{c.dialCode || 'N/A'}</p>
                      </div>
                    </div>
                    <span className="text-base font-black text-[#0b8d70] tabular-nums shrink-0">
                      {activeVal}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#5c708e]">
                    <span>
                      Mini: <b className="text-[#0b8d70]">{c.miniActive}</b> · Main: <b className="text-[#226bff]">{c.mainActive}</b>
                    </span>
                    <span className="tabular-nums">Paired: {pairedVal}</span>
                  </div>

                  <div className="mt-1.5 h-1.5 rounded-full bg-white/70 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0ec89c] to-[#226bff]"
                      style={{ width: `${Math.min(100, Math.max(4, c.sharePercent))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Paired Numbers & Server Sessions Explorer */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Cluster Selector */}
            <div className="flex items-center gap-1 p-1 rounded-2xl glass-subpanel text-xs font-bold">
              {(['all', 'mini', 'main'] as const).map((cl) => (
                <button
                  key={cl}
                  type="button"
                  onClick={() => setClusterFilter(cl)}
                  className={`px-3 py-1.5 rounded-xl uppercase text-[11px] cursor-pointer transition ${
                    clusterFilter === cl ? 'frosted-seg-active text-[#226bff] shadow-sm' : 'text-[#5c708e]'
                  }`}
                >
                  {cl === 'all' ? 'All (Mini+Main)' : cl}
                </button>
              ))}
            </div>

            {/* View Selector */}
            <div className="flex items-center gap-1 p-1 rounded-2xl glass-subpanel text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('servers')}
                className={`px-3 py-1.5 rounded-xl text-[11px] inline-flex items-center gap-1 cursor-pointer transition ${
                  viewMode === 'servers' ? 'frosted-seg-active text-[#0b8d70] shadow-sm' : 'text-[#5c708e]'
                }`}
              >
                <Server className="w-3 h-3" />
                <span>By Session Server ({filteredServers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('numbers')}
                className={`px-3 py-1.5 rounded-xl text-[11px] inline-flex items-center gap-1 cursor-pointer transition ${
                  viewMode === 'numbers' ? 'frosted-seg-active text-[#0b8d70] shadow-sm' : 'text-[#5c708e]'
                }`}
              >
                <Users className="w-3 h-3" />
                <span>All Numbers ({filteredUniqueNumbers.length})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#3d506b] cursor-pointer glass-subpanel px-2.5 py-1.5 rounded-xl">
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => setOnlineOnly(e.target.checked)}
                className="accent-[#0b8d70]"
              />
              <span>Real Active Only</span>
            </label>

            {viewMode === 'servers' && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#3d506b] cursor-pointer glass-subpanel px-2.5 py-1.5 rounded-xl">
                <input
                  type="checkbox"
                  checked={hideEmptyServers}
                  onChange={(e) => setHideEmptyServers(e.target.checked)}
                  className="accent-[#226bff]"
                />
                <span>Hide Empty</span>
              </label>
            )}

            <button
              type="button"
              onClick={() =>
                copyList(
                  filteredUniqueNumbers.map((n) => n.formattedPhone).join('\n'),
                  'all-visible-numbers'
                )
              }
              disabled={filteredUniqueNumbers.length === 0}
              className="glass-control h-8 px-3 rounded-xl text-[11px] font-bold text-[#141d30] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {copiedId === 'all-visible-numbers' ? <Check className="w-3.5 h-3.5 text-[#0b8d70]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'all-visible-numbers' ? 'Copied!' : `Copy ${filteredUniqueNumbers.length} Numbers`}</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#5c708e] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phone number (+92...), country name, session node (s1, mini-1), WhatsApp name, or @username..."
            className="frosted-input w-full h-11 pl-10 pr-4 rounded-2xl text-xs sm:text-sm font-semibold"
          />
        </div>

        {/* VIEW 1: BY SESSION / SERVER */}
        {viewMode === 'servers' ? (
          <div className="space-y-3">
            {filteredServers.length === 0 ? (
              <p className="text-center text-xs text-[#5c708e] py-8">
                Koi matching session server ya paired number nahi mila. Filters check karein.
              </p>
            ) : (
              filteredServers.map((srv) => (
                <div
                  key={`${srv.cluster}:${srv.baseUrl}`}
                  className="glass-subpanel rounded-2xl p-4 space-y-2.5 border border-white/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          srv.online ? 'bg-emerald-500 animate-pulse' : 'bg-rose-400'
                        }`}
                      />
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          srv.cluster === 'mini'
                            ? 'frosted-mint-card text-[#0b8d70]'
                            : 'bg-blue-500/15 text-[#226bff]'
                        }`}
                      >
                        {srv.cluster}
                      </span>
                      <span className="font-extrabold text-sm text-[#141d30] truncate">{srv.nodeId}</span>
                      <span className="text-[11px] font-mono text-[#5c708e] hidden sm:inline truncate">
                        {srv.baseUrl.replace(/^https?:\/\//, '')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="text-[#0b8d70] tabular-nums">
                        {srv.liveActiveCount} Active
                      </span>
                      <span className="text-[#5c708e] tabular-nums">
                        / {srv.pairedCount} Paired (Max {srv.maxSlots})
                      </span>
                      {srv.ramMb > 0 && (
                        <span className="font-mono text-[#5c708e] hidden md:inline">{srv.ramMb}MB</span>
                      )}
                      {srv.filteredNumbers.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            copyList(
                              srv.filteredNumbers.map((n) => n.formattedPhone).join('\n'),
                              `srv-${srv.cluster}-${srv.nodeId}`
                            )
                          }
                          className="glass-control px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === `srv-${srv.cluster}-${srv.nodeId}` ? (
                            <Check className="w-3 h-3 text-[#0b8d70]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copy</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {srv.filteredNumbers.length === 0 ? (
                    <p className="text-[11px] text-[#5c708e]">
                      {srv.online
                        ? srv.liveActiveCount > 0 && !srv.supportsFullList
                          ? `${srv.liveActiveCount} active session(s) running — deploy updated mini-bot to enumerate full numbers.`
                          : 'No matching numbers on this node.'
                        : srv.error || 'Server offline / sleeping'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {srv.filteredNumbers.map((num) => (
                        <div
                          key={`${srv.nodeId}-${num.phone}`}
                          className="rounded-xl bg-white/65 border border-white/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="text-base leading-none shrink-0">{num.country.flag}</span>
                            <div className="min-w-0">
                              <p className="font-mono font-bold text-[#141d30] truncate">
                                {num.formattedPhone}
                              </p>
                              <p className="text-[10px] text-[#5c708e] truncate">
                                {num.country.name}
                                {num.name ? ` · ${num.name}` : ''}
                                {num.creatorUsername ? ` · @${num.creatorUsername}` : ''}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              num.status === 'connected'
                                ? 'bg-emerald-500/15 text-[#0b8d70]'
                                : num.status === 'connecting'
                                ? 'bg-amber-500/15 text-amber-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {num.status === 'connected' ? 'ACTIVE' : num.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : (
          /* VIEW 2: ALL PAIRED NUMBERS TABLE */
          <div className="overflow-x-auto rounded-2xl border border-white/60">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="glass-subpanel border-b border-white/60 text-[#3d506b] font-extrabold">
                  <th className="py-3 px-3.5">Country</th>
                  <th className="py-3 px-3.5">Paired Number</th>
                  <th className="py-3 px-3.5">Name / Creator</th>
                  <th className="py-3 px-3.5">Cluster</th>
                  <th className="py-3 px-3.5">Session Server(s)</th>
                  <th className="py-3 px-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/60">
                {filteredUniqueNumbers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#5c708e]">
                      Koi matching number nahi mila.
                    </td>
                  </tr>
                ) : (
                  filteredUniqueNumbers.map((num) => (
                    <tr key={num.phone} className="hover:bg-white/40 transition">
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#141d30]">
                          <span>{num.country.flag}</span>
                          <span>{num.country.name}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 font-mono font-bold text-[#141d30] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#226bff]" />
                          {num.formattedPhone}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5">
                        <p className="font-semibold text-[#141d30] truncate max-w-[160px]">
                          {num.name || 'WhatsApp User'}
                        </p>
                        {num.creatorUsername && (
                          <p className="text-[10px] text-[#0b8d70] font-bold">
                            @{num.creatorUsername} {num.botName ? `· ${num.botName}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {num.clusters.includes('mini') && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase frosted-mint-card text-[#0b8d70]">
                              MINI
                            </span>
                          )}
                          {num.clusters.includes('main') && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-blue-500/15 text-[#226bff]">
                              MAIN
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#3d506b]">
                        {num.nodes.join(', ')}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full font-black text-[10px] uppercase ${
                            num.status === 'connected'
                              ? 'frosted-mint-card text-[#0b8d70]'
                              : num.status === 'connecting'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {num.status === 'connected' ? 'ACTIVE' : num.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
