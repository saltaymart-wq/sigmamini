'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Layers,
  MessageSquareQuote,
  Radio,
  RefreshCw,
  Send,
  Server,
  Sparkles,
  Zap
} from 'lucide-react';
import type { ServerSessionGroup, UniqueNumberItem } from '@/lib/liveSessionsAggregator';
import { aggregateClusterTelemetry } from '@/lib/liveSessionsAggregator';
import { apiUrl } from '@/lib/clientHelpers';

interface GlobalPingConsoleProps {
  getAuthHeaders: (includeJson?: boolean) => Promise<Record<string, string>>;
}

type PingMode = 'single' | 'server' | 'mini_all' | 'all_clusters';

interface PingResultItem {
  ok: boolean;
  found?: boolean;
  cluster: 'mini' | 'main';
  nodeId: string;
  engine?: string;
  fromDigits: string;
  toDigits: string;
  iqMs?: number;
  sendMs?: number;
  ramMb?: number;
  quoteIncluded?: boolean;
  autoUnblockedBeforeSend?: boolean;
  chatDeleted?: boolean;
  blockedAfterSend?: boolean;
  deleteError?: string;
  blockError?: string;
  error?: string;
}

const PRESET_QUOTES = [
  {
    label: 'Giveaway Invite',
    text: 'Join Saqib Bot Official Channel Giveaway — zero signup needed! Claim your referral link: https://www.mrsaqib.me/referral'
  },
  {
    label: 'Motivational',
    text: 'Stay consistent, build quietly, and let your uptime speak louder than noise. — Saqib Bot Cloud'
  },
  {
    label: 'Saqib Bot Greeting',
    text: 'Assalam-o-Alaikum! Your Saqib Bot session is live 24/7 at high speed. Pair free anytime at https://www.mrsaqib.me/bot'
  }
];

export default function GlobalPingConsole({ getAuthHeaders }: GlobalPingConsoleProps) {
  const [mode, setMode] = useState<PingMode>('server');
  const [fromPhone, setFromPhone] = useState('');
  const [selectedNodeUrls, setSelectedNodeUrls] = useState<string[]>([]);
  const [serverClusterFilter, setServerClusterFilter] = useState<'all' | 'mini' | 'main'>('all');
  const [serverSearch, setServerSearch] = useState('');
  const [toNumbers, setToNumbers] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [autoClean, setAutoClean] = useState(true);

  const [loadingNodes, setLoadingNodes] = useState(false);
  const [serverGroups, setServerGroups] = useState<ServerSessionGroup[]>([]);
  const [activeNumbers, setActiveNumbers] = useState<UniqueNumberItem[]>([]);
  const [allPairedNumbers, setAllPairedNumbers] = useState<UniqueNumberItem[]>([]);
  const [senderSearch, setSenderSearch] = useState('');
  const [senderOnlineOnly, setSenderOnlineOnly] = useState(false);
  const [targetSearch, setTargetSearch] = useState('');

  const [dispatching, setDispatching] = useState(false);
  const [error, setError] = useState('');
  const [dispatchSummary, setDispatchSummary] = useState<{
    serversChecked: number;
    targetsCount: number;
    sentCount: number;
    failedCount: number;
    results: PingResultItem[];
  } | null>(null);

  const loadServersAndSessions = useCallback(async () => {
    setLoadingNodes(true);
    try {
      const headers = await getAuthHeaders(false);
      const miniRes = await fetch(apiUrl('/api/admin/live-sessions?cluster=mini'), { headers, cache: 'no-store' });
      const miniJson = await miniRes.json().catch(() => null);
      const miniGroups: ServerSessionGroup[] = Array.isArray(miniJson?.sessions) ? miniJson.sessions : [];

      if (miniGroups.length > 0) {
        const agg = aggregateClusterTelemetry(miniGroups);
        setServerGroups(agg.sessions);
        setAllPairedNumbers(agg.numbers);
        setActiveNumbers(agg.numbers.filter((n) => n.status === 'connected'));
        const firstActiveMini = agg.sessions.find((s) => s.online && s.numbers.length > 0) || agg.sessions.find((s) => s.online);
        if (firstActiveMini) {
          setSelectedNodeUrls((prev) => (prev.length > 0 ? prev : [firstActiveMini.baseUrl]));
        }
      }

      const mainRes = await fetch(apiUrl('/api/admin/live-sessions?cluster=main'), { headers, cache: 'no-store' });
      const mainJson = await mainRes.json().catch(() => null);
      const mainGroups: ServerSessionGroup[] = Array.isArray(mainJson?.sessions) ? mainJson.sessions : [];

      if (miniGroups.length > 0 || mainGroups.length > 0) {
        const merged = [...miniGroups, ...mainGroups];
        const agg = aggregateClusterTelemetry(merged);
        setServerGroups(agg.sessions);
        setAllPairedNumbers(agg.numbers);
        setActiveNumbers(agg.numbers.filter((n) => n.status === 'connected'));
      }
    } catch {
      // Non-blocking: manual phone entry always works
    } finally {
      setLoadingNodes(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    loadServersAndSessions();
  }, [loadServersAndSessions]);

  const sortedServers = useMemo(() => {
    return [...serverGroups].sort((a, b) => {
      if (a.cluster !== b.cluster) return a.cluster === 'mini' ? -1 : 1;
      if (b.liveActiveCount !== a.liveActiveCount) return b.liveActiveCount - a.liveActiveCount;
      return a.nodeId.localeCompare(b.nodeId);
    });
  }, [serverGroups]);

  const selectedServerObjs = useMemo(
    () => serverGroups.filter((s) => selectedNodeUrls.includes(s.baseUrl)),
    [serverGroups, selectedNodeUrls]
  );

  const filteredServers = useMemo(() => {
    const q = serverSearch.trim().toLowerCase();
    return sortedServers.filter((s) => {
      if (serverClusterFilter !== 'all' && s.cluster !== serverClusterFilter) return false;
      if (!q) return true;
      return (
        s.nodeId.toLowerCase().includes(q) ||
        s.cluster.toLowerCase().includes(q) ||
        s.numbers.some((n) => n.phone.includes(q))
      );
    });
  }, [sortedServers, serverClusterFilter, serverSearch]);

  const toggleSelectedServer = (baseUrl: string) => {
    setSelectedNodeUrls((prev) =>
      prev.includes(baseUrl) ? prev.filter((u) => u !== baseUrl) : [...prev, baseUrl]
    );
  };

  const selectedServerActivePairs = useMemo(() => {
    const out: Array<{ phone: string; flag: string; nodeId: string }> = [];
    for (const srv of selectedServerObjs) {
      for (const n of srv.numbers) {
        if (n.status === 'connected') {
          out.push({ phone: n.phone, flag: n.country.flag, nodeId: srv.nodeId });
        }
      }
    }
    return out;
  }, [selectedServerObjs]);

  const selectedTargetList = useMemo(() => {
    return toNumbers
      .split(/[\s,;\n]+/)
      .map((t) => t.replace(/\D+/g, ''))
      .filter((d) => d.length >= 7);
  }, [toNumbers]);

  const toggleTargetNumber = (phone: string) => {
    const clean = phone.replace(/\D+/g, '');
    if (!clean) return;
    const exists = selectedTargetList.includes(clean);
    if (exists) {
      const next = selectedTargetList.filter((n) => n !== clean);
      setToNumbers(next.join('\n'));
    } else {
      if (selectedTargetList.length >= 15) {
        setError('Max 15 target numbers allowed per run.');
        return;
      }
      setError('');
      setToNumbers([...selectedTargetList, clean].join('\n'));
    }
  };

  const selectedSingleSenderObj = useMemo(() => {
    const clean = fromPhone.replace(/\D+/g, '');
    if (!clean) return null;
    return allPairedNumbers.find((n) => n.phone === clean) || null;
  }, [allPairedNumbers, fromPhone]);

  const filteredSenderCandidates = useMemo(() => {
    const q = senderSearch.trim().toLowerCase();
    return allPairedNumbers
      .filter((n) => {
        if (senderOnlineOnly && n.status !== 'connected') return false;
        if (!q) return true;
        return (
          n.phone.includes(q) ||
          n.country.name.toLowerCase().includes(q) ||
          n.nodes.some((nd) => nd.toLowerCase().includes(q)) ||
          (n.creatorUsername || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 80);
  }, [allPairedNumbers, senderSearch, senderOnlineOnly]);

  const filteredTargetCandidates = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return activeNumbers.slice(0, 60);
    return activeNumbers
      .filter(
        (n) =>
          n.phone.includes(q) ||
          n.country.name.toLowerCase().includes(q) ||
          n.nodes.some((nd) => nd.toLowerCase().includes(q)) ||
          (n.creatorUsername || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [activeNumbers, targetSearch]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDispatchSummary(null);

    if (!toNumbers.trim()) {
      setError('Kam az kam ek target WhatsApp number enter karein (e.g. 923001112233).');
      return;
    }
    if (mode === 'single' && !fromPhone.trim()) {
      setError('Single Session mode ke liye sender paired number select ya enter karein.');
      return;
    }
    if (mode === 'server' && selectedNodeUrls.length === 0) {
      setError('Kam az kam 1 Mini ya Main server select karein.');
      return;
    }

    setDispatching(true);
    try {
      const headers = await getAuthHeaders(true);
      const sessionPhonesByUrl: Record<string, string[]> = {};
      if (mode === 'server') {
        for (const srv of selectedServerObjs) {
          sessionPhonesByUrl[srv.baseUrl] = srv.numbers
            .filter((n) => n.status === 'connected')
            .map((n) => n.phone);
        }
      }

      let preferredSingleNodeUrl: string | undefined;
      if (mode === 'single') {
        const cleanSender = fromPhone.replace(/\D+/g, '');
        const matchSrv = serverGroups.find((srv) =>
          srv.numbers.some((n) => n.phone === cleanSender && n.status === 'connected')
        );
        preferredSingleNodeUrl = matchSrv?.baseUrl;
      }

      const res = await fetch(apiUrl('/api/admin/send-ping'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode,
          fromPhone: mode === 'single' ? fromPhone.trim() : undefined,
          nodeUrl: mode === 'single' ? preferredSingleNodeUrl : undefined,
          nodeUrls: mode === 'server' ? selectedNodeUrls : undefined,
          sessionPhonesByUrl: mode === 'server' ? sessionPhonesByUrl : undefined,
          toNumbers: toNumbers.trim(),
          customMessage: customMessage.trim(),
          autoClean
        })
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || `Dispatch failed (HTTP ${res.status})`);
        return;
      }

      setDispatchSummary({
        serversChecked: Number(json.serversChecked || 0),
        targetsCount: Number(json.targetsCount || 0),
        sentCount: Number(json.sentCount || 0),
        failedCount: Number(json.failedCount || 0),
        results: Array.isArray(json.results) ? json.results : []
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error during ping dispatch.');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#226bff] to-[#0ec89c] text-white flex items-center justify-center shadow-md">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[#141d30]">
              Global Session Ping &amp; Custom Quote Console
            </h2>
            <p className="text-xs text-[#5c708e]">
              Kisi 1 paired number, pooray Mini server ke 2-3+ pairs, ya poore cluster se live ping + custom message/quote bhejein.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadServersAndSessions}
          disabled={loadingNodes}
          className="frosted-pill h-9 px-4 rounded-xl text-xs font-extrabold text-[#141d30] inline-flex items-center gap-2 cursor-pointer hover:bg-white/90"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#226bff] ${loadingNodes ? 'animate-spin' : ''}`} />
          <span>{loadingNodes ? 'Scanning Nodes...' : `Sync Live Nodes (${activeNumbers.length} Online)`}</span>
        </button>
      </div>

      {/* Main Form */}
      <form onSubmit={handleDispatch} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-5">
        {/* Mode Switcher */}
        <div className="space-y-2">
          <label className="text-xs font-extrabold text-[#141d30] uppercase tracking-wider block">
            1. Select Dispatch Mode
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('server')}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                mode === 'server'
                  ? 'bg-[#226bff]/10 border-[#226bff] text-[#141d30] shadow-xs'
                  : 'bg-white/60 border-white/80 text-[#4c607c] hover:bg-white/90'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                <Server className="w-4 h-4 text-[#226bff]" />
                <span>Select Servers (1 or More)</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                1 ya multiple Mini/Main servers select karke sab pairs se ek sath send karein.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('mini_all')}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                mode === 'mini_all'
                  ? 'bg-[#0ec89c]/15 border-[#0b8d70] text-[#141d30] shadow-xs'
                  : 'bg-white/60 border-white/80 text-[#4c607c] hover:bg-white/90'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                <Layers className="w-4 h-4 text-[#0b8d70]" />
                <span>ALL Mini Servers</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                Har Mini server par jitne bhi pairs active hain sab se ek sath ping.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('all_clusters')}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                mode === 'all_clusters'
                  ? 'bg-purple-500/10 border-purple-600 text-[#141d30] shadow-xs'
                  : 'bg-white/60 border-white/80 text-[#4c607c] hover:bg-white/90'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                <Radio className="w-4 h-4 text-purple-600" />
                <span>ALL Main + Mini</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                Poora cluster (Main + Mini) ke har live connected number se broadcast.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('single')}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                mode === 'single'
                  ? 'bg-amber-500/15 border-amber-500 text-[#141d30] shadow-xs'
                  : 'bg-white/60 border-white/80 text-[#4c607c] hover:bg-white/90'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Single Session</span>
              </div>
              <p className="text-[11px] opacity-80 mt-1">
                Sirf kisi 1 specific paired WhatsApp number se ping bhejein.
              </p>
            </button>
          </div>
        </div>

        {/* Mode-specific Selector */}
        {mode === 'single' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#141d30]">Selected Sender Number</span>
                  {selectedSingleSenderObj ? (
                    selectedSingleSenderObj.status === 'connected' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-400 text-[11px] font-black">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Connected · {selectedSingleSenderObj.nodes.join(', ')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-bold">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        {selectedSingleSenderObj.status === 'connecting' ? 'Connecting' : 'Offline'} · {selectedSingleSenderObj.nodes.join(', ')}
                      </span>
                    )
                  ) : fromPhone.trim() ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold">
                      Custom Number (Will Scan Cluster)
                    </span>
                  ) : null}
                </div>
                <input
                  type="text"
                  value={fromPhone}
                  onChange={(e) => setFromPhone(e.target.value)}
                  placeholder="Click any paired number below or type (e.g. 923001112233)"
                  className={`w-full h-11 px-3.5 rounded-xl border text-xs font-extrabold focus:outline-none transition ${
                    selectedSingleSenderObj?.status === 'connected'
                      ? 'bg-emerald-50/90 border-emerald-400 text-emerald-950'
                      : 'bg-white/95 border-[#bfd4ea] text-[#141d30]'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#141d30]">
                    Search All Paired Numbers ({activeNumbers.length} Connected / {allPairedNumbers.length} Total)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#141d30] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={senderOnlineOnly}
                      onChange={(e) => setSenderOnlineOnly(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>Connected Only</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={senderSearch}
                  onChange={(e) => setSenderSearch(e.target.value)}
                  placeholder="Search paired number, server (sigmamd, s1), or country..."
                  className="w-full h-11 px-3.5 rounded-xl bg-white/95 border border-[#bfd4ea] text-xs font-semibold text-[#141d30] focus:outline-none focus:border-[#226bff]"
                />
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white/80 border border-[#d6e4f2] max-h-40 overflow-y-auto flex flex-wrap gap-1.5">
              {loadingNodes && allPairedNumbers.length === 0 ? (
                <span className="text-[11px] text-[#5c708e] py-1">Loading paired numbers...</span>
              ) : filteredSenderCandidates.length === 0 ? (
                <span className="text-[11px] text-[#5c708e] py-1">No matching paired number found.</span>
              ) : (
                filteredSenderCandidates.map((n) => {
                  const isConnected = n.status === 'connected';
                  const isSelected = fromPhone.replace(/\D+/g, '') === n.phone;
                  const nodeLabel = n.nodes[0] || (n.miniActive ? 'mini' : 'main');
                  return (
                    <button
                      key={n.phone}
                      type="button"
                      onClick={() => setFromPhone(n.phone)}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isSelected && isConnected
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                          : isSelected
                          ? 'bg-[#226bff] text-white border-[#226bff] shadow-xs'
                          : isConnected
                          ? 'bg-emerald-50/90 hover:bg-emerald-100 text-emerald-950 border-emerald-300'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                      title={`Status: ${n.status} | Server(s): ${n.nodes.join(', ')}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isConnected
                            ? isSelected
                              ? 'bg-white animate-pulse'
                              : 'bg-emerald-500 animate-pulse'
                            : 'bg-slate-400'
                        }`}
                      />
                      <span>{n.country.flag}</span>
                      <span>+{n.phone}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded-md font-extrabold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : isConnected
                            ? 'bg-emerald-200/70 text-emerald-900'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {nodeLabel}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {mode === 'server' && (
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-[#141d30]">
                Select 1 or More Server Nodes ({selectedNodeUrls.length} Selected · {selectedServerActivePairs.length} Live Pairs)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const top3 = sortedServers
                      .filter((s) => s.online && s.liveActiveCount > 0)
                      .slice(0, 3)
                      .map((s) => s.baseUrl);
                    setSelectedNodeUrls(top3);
                  }}
                  className="px-2.5 py-1 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-extrabold cursor-pointer"
                >
                  Top 3 Active
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const allOnlineMini = sortedServers
                      .filter((s) => s.cluster === 'mini' && s.online && s.liveActiveCount > 0)
                      .slice(0, 50)
                      .map((s) => s.baseUrl);
                    setSelectedNodeUrls(allOnlineMini);
                  }}
                  className="px-2.5 py-1 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-800 text-[10px] font-extrabold cursor-pointer"
                >
                  All Active Mini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const allOnlineMain = sortedServers
                      .filter((s) => s.cluster === 'main' && s.online && s.liveActiveCount > 0)
                      .slice(0, 50)
                      .map((s) => s.baseUrl);
                    setSelectedNodeUrls(allOnlineMain);
                  }}
                  className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold cursor-pointer"
                >
                  All Active Main
                </button>
                {selectedNodeUrls.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedNodeUrls([])}
                    className="px-2.5 py-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-extrabold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white/80 border border-[#d6e4f2] space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1 shrink-0">
                  {[
                    { id: 'all' as const, label: `All (${serverGroups.length})` },
                    { id: 'mini' as const, label: `Mini (${serverGroups.filter((s) => s.cluster === 'mini').length})` },
                    { id: 'main' as const, label: `Main (${serverGroups.filter((s) => s.cluster === 'main').length})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setServerClusterFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                        serverClusterFilter === f.id
                          ? 'bg-white text-[#141d30] shadow-xs'
                          : 'text-[#5c708e] hover:text-[#141d30]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={serverSearch}
                  onChange={(e) => setServerSearch(e.target.value)}
                  placeholder="Search Mini or Main server (e.g. sigmamd35, mini-1, s3, or phone)..."
                  className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#141d30] focus:outline-none focus:border-[#226bff]"
                />
              </div>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                {filteredServers.map((s) => {
                  const isSelected = selectedNodeUrls.includes(s.baseUrl);
                  return (
                    <button
                      key={s.baseUrl}
                      type="button"
                      onClick={() => toggleSelectedServer(s.baseUrl)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#226bff] text-white border-[#226bff] shadow-xs'
                          : 'bg-white hover:bg-slate-50 text-[#141d30] border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : s.cluster === 'mini'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {s.cluster}
                          </span>
                          <span className="font-extrabold text-[11px] truncate">{s.nodeId}</span>
                        </div>
                        <p className={`text-[10px] mt-0.5 ${isSelected ? 'text-white/85' : 'text-[#5c708e]'}`}>
                          {s.online ? `${s.liveActiveCount} live pair(s) · ${s.ramMb} MB` : 'Offline'}
                        </p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 text-[10px] font-black ${
                          isSelected ? 'bg-white text-[#226bff] border-white' : 'border-slate-300'
                        }`}
                      >
                        {isSelected ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedServerActivePairs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pt-0.5">
                {selectedServerActivePairs.slice(0, 40).map((item, idx) => (
                  <span
                    key={`${item.nodeId}-${item.phone}-${idx}`}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-100/90 text-emerald-900 border border-emerald-300 text-[11px] font-bold"
                  >
                    {item.flag} +{item.phone} <span className="opacity-70">({item.nodeId})</span>
                  </span>
                ))}
                {selectedServerActivePairs.length > 40 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] font-bold">
                    +{selectedServerActivePairs.length - 40} more
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Target Receiver & Quote (Balanced 2-Column Input Row) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-xs font-bold text-[#141d30] block">
                2. Target Receiver WhatsApp Number(s) ({selectedTargetList.length}/15)
              </label>
              <div className="flex items-center gap-1.5">
                {filteredTargetCandidates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const pick = filteredTargetCandidates.slice(0, 5).map((n) => n.phone);
                      setToNumbers(Array.from(new Set([...selectedTargetList, ...pick])).slice(0, 15).join('\n'));
                    }}
                    className="px-2 py-0.5 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-extrabold cursor-pointer"
                  >
                    + First 5
                  </button>
                )}
                {toNumbers.trim() && (
                  <button
                    type="button"
                    onClick={() => setToNumbers('')}
                    className="px-2 py-0.5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-extrabold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={3}
              value={toNumbers}
              onChange={(e) => setToNumbers(e.target.value)}
              placeholder={'Type target number(s): e.g. 923478936242\n447700900077 (or click paired sessions below)'}
              className="w-full p-3.5 rounded-2xl bg-white/95 border border-[#bfd4ea] text-xs font-bold text-[#141d30] focus:outline-none focus:border-[#226bff]"
            />
            <p className="text-[11px] text-[#5c708e]">
              Country code ke sath manual number likhein ya neeche live paired list se click karke add karein.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-xs font-bold text-[#141d30] flex items-center gap-1.5">
                <MessageSquareQuote className="w-3.5 h-3.5 text-[#226bff]" />
                <span>3. Custom Quote / Message (Optional)</span>
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_QUOTES.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setCustomMessage(q.text)}
                    className="px-2.5 py-0.5 rounded-full bg-[#226bff]/10 hover:bg-[#226bff]/20 text-[#226bff] text-[10px] font-extrabold cursor-pointer"
                  >
                    + {q.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Write any quote, giveaway invite, or custom message to attach inside the Ping Report card..."
              className="w-full p-3.5 rounded-2xl bg-white/95 border border-[#bfd4ea] text-xs font-semibold text-[#141d30] focus:outline-none focus:border-[#226bff]"
            />
            <p className="text-[11px] text-[#5c708e]">
              Ping number (e.g. 99) ke sath aapka custom message normal text ki tarah jayega — koi extra text, ms/md ya channel link nahi.
            </p>
          </div>
        </div>

        {/* Optional Quick Picker: Live Paired Numbers With Server Name */}
        <div className="p-3 rounded-2xl bg-white/75 border border-[#d6e4f2] space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#141d30]">
              Quick Pick Target from Live Paired Numbers ({activeNumbers.length} Online)
            </span>
            <input
              type="text"
              value={targetSearch}
              onChange={(e) => setTargetSearch(e.target.value)}
              placeholder="Filter number, country, or server (e.g. sigmamd, s45, 923...)"
              className="w-full sm:w-72 h-8 px-3 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-[#141d30] focus:outline-none focus:border-[#226bff]"
            />
          </div>
          <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1.5 pr-1">
            {loadingNodes && activeNumbers.length === 0 ? (
              <span className="text-[11px] text-[#5c708e] py-1">Loading live paired numbers...</span>
            ) : filteredTargetCandidates.length === 0 ? (
              <span className="text-[11px] text-[#5c708e] py-1">No matching paired sessions found.</span>
            ) : (
              filteredTargetCandidates.map((n) => {
                const isPicked = selectedTargetList.includes(n.phone);
                const nodeLabel = n.nodes[0] || (n.miniActive ? 'mini' : 'main');
                return (
                  <button
                    key={n.phone}
                    type="button"
                    onClick={() => toggleTargetNumber(n.phone)}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      isPicked
                        ? 'bg-[#226bff] text-white border-[#226bff] shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-[#141d30] border-slate-200'
                    }`}
                    title={`Server(s): ${n.nodes.join(', ')}`}
                  >
                    <span>{n.country.flag}</span>
                    <span>+{n.phone}</span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-md font-extrabold ${
                        isPicked ? 'bg-white/20 text-white' : 'bg-slate-100 text-[#5c708e]'
                      }`}
                    >
                      {nodeLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {error && (
          <div className="frosted-blush-card rounded-2xl p-3 text-xs font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/80 border border-[#d6e4f2] text-[11px] font-bold text-[#141d30] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoClean}
              onChange={(e) => setAutoClean(e.target.checked)}
              className="rounded accent-[#226bff]"
            />
            <span>
              Auto-Unblock ➔ Send Ping ➔ Delete Chat ➔ Block Target
            </span>
          </label>

          <button
            type="submit"
            disabled={dispatching}
            className="cta-liquid-btn h-11 px-6 rounded-2xl text-white font-black text-xs inline-flex items-center gap-2 shadow-lg disabled:opacity-60 cursor-pointer"
          >
            {dispatching ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Dispatching Global Ping...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send Ping &amp; Quote Now</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Dispatch Results */}
      {dispatchSummary && (
        <div className="frosted-ios-card rounded-[28px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0b8d70]" />
              <h3 className="text-sm font-black text-[#141d30]">Live Dispatch Report</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                Servers Checked: {dispatchSummary.serversChecked}
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                Delivered: {dispatchSummary.sentCount}
              </span>
              {dispatchSummary.failedCount > 0 && (
                <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-700">
                  Failed: {dispatchSummary.failedCount}
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[#5c708e]">
                  <th className="py-2 px-3">Sender Session</th>
                  <th className="py-2 px-3">Server Node</th>
                  <th className="py-2 px-3">Target</th>
                  <th className="py-2 px-3">Speed (RTT / Send)</th>
                  <th className="py-2 px-3">Quote</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50">
                {dispatchSummary.results.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-5 text-center text-[#5c708e]">
                      No active paired sessions answered in the selected scope.
                    </td>
                  </tr>
                ) : (
                  dispatchSummary.results.map((r, idx) => (
                    <tr key={`${r.nodeId}-${r.fromDigits}-${r.toDigits}-${idx}`} className="hover:bg-white/40">
                      <td className="py-2.5 px-3 font-bold text-[#141d30]">+{r.fromDigits}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-[11px] text-slate-800">
                          [{r.cluster.toUpperCase()}] {r.nodeId}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#3d506b]">+{r.toDigits}</td>
                      <td className="py-2.5 px-3 font-bold text-[#0b8d70]">
                        {r.ok ? `${r.iqMs ?? '-'} ms / ${r.sendMs ?? '-'} ms` : '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        {r.quoteIncluded ? (
                          <span className="text-[11px] font-bold text-[#226bff]">Included</span>
                        ) : (
                          <span className="text-[11px] text-[#5c708e]">Standard Card</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {r.ok ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                            </span>
                            {r.autoUnblockedBeforeSend && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                Re-Unblocked
                              </span>
                            )}
                            {r.chatDeleted && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Chat Deleted
                              </span>
                            )}
                            {r.blockedAfterSend && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                Blocked
                              </span>
                            )}
                            {!r.chatDeleted && r.deleteError && (
                              <span
                                title={r.deleteError}
                                className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
                              >
                                Del Warn: {r.deleteError.slice(0, 32)}
                              </span>
                            )}
                            {!r.blockedAfterSend && r.blockError && (
                              <span
                                title={r.blockError}
                                className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold"
                              >
                                Block Err: {r.blockError.slice(0, 36)}
                              </span>
                            )}
                            {autoClean && !r.chatDeleted && !r.blockedAfterSend && !r.deleteError && !r.blockError && r.fromDigits !== r.toDigits && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                Legacy Worker (Redeploy Needed)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-rose-600 font-semibold">{r.error || 'Failed'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
