'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiUrl } from '@/lib/clientHelpers';
import {
  ShieldAlert,
  Users,
  Crown,
  Sparkles,
  Radio,
  Search,
  RefreshCw,
  Ban,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Sliders,
  LogOut,
  Phone,
  Server,
  Zap,
  Infinity as InfinityIcon,
  Save,
  MinusCircle
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import LiveSessionsCountryPanel from './LiveSessionsCountryPanel';
import GlobalPingConsole from './GlobalPingConsole';
import MasterControlsPanel from './MasterControlsPanel';

export interface CreatorItem {
  id: string;
  username: string;
  email: string;
  bot_name: string;
  owner_name: string;
  owner_number: string;
  plan: string;
  max_pairs: number;
  is_unlimited?: boolean;
  verified_referrals_count: number;
  referred_by: string | null;
  is_suspended: boolean;
  registration_ip?: string;
  activeBotsCount: number;
  created_at: string;
}

export interface StatsData {
  totalCreators: number;
  freeCreators: number;
  proCreators: number;
  unlimitedCreators?: number;
  bannedCreators: number;
  totalActiveBots: number;
  totalReferrals: number;
  totalWorkers: number;
}

export interface WorkerNodeItem {
  id: string;
  base_url: string;
  is_active: boolean;
  accepting_pairs?: boolean;
  max_sessions: number;
  active_sessions: number;
  ram_mb?: number;
  last_heartbeat_at?: string;
}

interface MasterAdminDashboardProps {
  masterKey: string;
  onLogout: () => void;
}

export default function MasterAdminDashboard({ masterKey, onLogout }: MasterAdminDashboardProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const [stats, setStats] = useState<StatsData>({
    totalCreators: 0,
    freeCreators: 0,
    proCreators: 0,
    bannedCreators: 0,
    totalActiveBots: 0,
    totalReferrals: 0,
    totalWorkers: 0
  });

  const [oneAccountPerIp, setOneAccountPerIp] = useState(true);
  const [freeMaxBotsInput, setFreeMaxBotsInput] = useState<number>(1);
  const [proMaxBotsInput, setProMaxBotsInput] = useState<number>(8);
  const [proRefsRequiredInput, setProRefsRequiredInput] = useState<number>(15);
  const [applyQuotaToExisting, setApplyQuotaToExisting] = useState<boolean>(true);
  const [savingQuotas, setSavingQuotas] = useState(false);

  const [creators, setCreators] = useState<CreatorItem[]>([]);
  const [workers, setWorkers] = useState<WorkerNodeItem[]>([]);
  const [workerUrlsText, setWorkerUrlsText] = useState('');
  const [syncingWorkers, setSyncingWorkers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tabFilter, setTabFilter] = useState<'all' | 'free' | 'pro' | 'unlimited' | 'banned'>('all');
  const [sectionTab, setSectionTab] = useState<'live' | 'controls' | 'ping' | 'creators'>('live');
  const [visitedTabs, setVisitedTabs] = useState<Record<'live' | 'controls' | 'ping' | 'creators', boolean>>({
    live: true,
    controls: false,
    ping: false,
    creators: false
  });

  const switchSectionTab = useCallback((tab: 'live' | 'controls' | 'ping' | 'creators') => {
    setSectionTab(tab);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, []);

  const getAuthHeaders = useCallback(async (includeJson = false) => {
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (masterKey) headers['x-master-key'] = masterKey;

    try {
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      if (sess.session?.access_token) {
        headers['Authorization'] = `Bearer ${sess.session.access_token}`;
      }
    } catch {
      // ignore if supabase not active
    }
    return headers;
  }, [masterKey]);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    setActionMsg('');
    try {
      const headers = await getAuthHeaders(false);
      const res = await fetch(apiUrl('/api/admin/mradmin'), { headers });
      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Access denied.');
      }

      setStats(json.stats);
      setOneAccountPerIp(json.settings?.oneAccountPerIp !== false);
      if (json.settings) {
        setFreeMaxBotsInput(Number(json.settings.freeMaxBots ?? 1));
        setProMaxBotsInput(Number(json.settings.proMaxBots ?? 8));
        setProRefsRequiredInput(Number(json.settings.proReferralsRequired ?? 15));
      }
      setWorkers(Array.isArray(json.workers) ? json.workers : []);
      setCreators(json.creators || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  async function handleSyncWorkers() {
    setSyncingWorkers(true);
    setError('');
    setActionMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const rawUrls = workerUrlsText
        .split(/[\s,;]+/)
        .map((u) => u.trim())
        .filter(Boolean);

      // Chunk 120+ URLs into 25-URL waves so Vercel serverless calls finish < 6s with zero 504 timeouts
      const chunks: string[][] = [];
      if (rawUrls.length > 0) {
        for (let i = 0; i < rawUrls.length; i += 25) {
          chunks.push(rawUrls.slice(i, i + 25));
        }
      } else {
        chunks.push([]);
      }

      let totalChecked = 0;
      let onlineCount = 0;
      const allOffline: string[] = [];
      let latestWorkers: WorkerNodeItem[] = workers;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (chunks.length > 1) {
          setActionMsg(`Waking Heroku dynos... Wave ${i + 1}/${chunks.length}`);
        }
        const res = await fetch(apiUrl('/api/admin/mradmin'), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'sync_workers',
            urlsText: chunk.join('\n'),
            onlyPassedUrls: chunk.length > 0
          })
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'Worker sync failed');
        totalChecked += Number(json.totalChecked || 0);
        onlineCount += Number(json.onlineCount || 0);
        if (Array.isArray(json.offlineUrls)) allOffline.push(...json.offlineUrls);
        if (Array.isArray(json.workers)) latestWorkers = json.workers;
      }

      setWorkers(latestWorkers);
      setStats((s) => ({ ...s, totalWorkers: latestWorkers.length }));
      setWorkerUrlsText('');
      const offNote = allOffline.length ? ` (${allOffline.length} offline/sleeping)` : '';
      setActionMsg(`Cluster Synced: ${onlineCount}/${totalChecked} Heroku dynos awake & active!${offNote}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Worker sync failed');
    } finally {
      setSyncingWorkers(false);
    }
  }

  async function handleToggleAntiAbuse() {
    const nextVal = !oneAccountPerIp;
    setLoading(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'toggle_antiabuse', enabled: nextVal })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      setOneAccountPerIp(nextVal);
      setActionMsg(`1 Account Per Device / IP policy ${nextVal ? 'ENABLED' : 'DISABLED'} successfully!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Anti-abuse policy update failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleSuspension(creatorId: string, currentSuspended: boolean) {
    const nextVal = !currentSuspended;
    setLoading(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'toggle_suspension', creatorId, suspend: nextVal })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Action failed');
      setActionMsg(`Creator ${nextVal ? 'BANNED / SUSPENDED (Live Bots Disconnected)' : 'UNBANNED / ACTIVATED'}!`);
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
      setLoading(false);
    }
  }

  async function handleSaveQuotaSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingQuotas(true);
    setError('');
    setActionMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'update_quota_settings',
          freeMaxBots: freeMaxBotsInput,
          proMaxBots: proMaxBotsInput,
          proReferralsRequired: proRefsRequiredInput,
          applyToExisting: applyQuotaToExisting
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Quota settings save failed');
      setActionMsg(
        `Platform Quotas Updated: Free = ${freeMaxBotsInput} Bots, PRO = ${proMaxBotsInput} Bots, Referrals Required = ${proRefsRequiredInput}!`
      );
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Quota save failed');
    } finally {
      setSavingQuotas(false);
    }
  }

  async function handleSetPlan(
    creatorId: string,
    mode: 'free' | 'pro' | 'unlimited' | 'custom',
    customMaxPairs?: number
  ) {
    setLoading(true);
    try {
      const targetMaxPairs =
        mode === 'unlimited'
          ? 9999
          : mode === 'pro'
          ? proMaxBotsInput
          : mode === 'custom'
          ? Math.max(0, Number(customMaxPairs ?? 1))
          : freeMaxBotsInput;

      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'set_plan',
          creatorId,
          mode,
          plan: mode === 'free' ? 'free' : 'pro',
          maxPairs: targetMaxPairs
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Plan change failed');
      setActionMsg(
        mode === 'unlimited'
          ? 'User upgraded to UNLIMITED (∞) Bot Slots!'
          : `Quota updated to ${String(json.plan).toUpperCase()} (${json.max_pairs} Slots)!`
      );
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Plan change failed');
      setLoading(false);
    }
  }

  async function handleCustomSlots(creatorId: string, currentMax: number, username: string) {
    const raw = window.prompt(
      `@${username} ke liye custom bot slots likhein (e.g. 2, 3, 6, 10 ya 9999 = Unlimited):`,
      String(currentMax)
    );
    if (raw === null) return;
    const parsed = Math.floor(Number(raw.trim()));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Valid positive number darj karein (e.g. 2, 3, 6, 10).');
      return;
    }
    await handleSetPlan(creatorId, parsed >= 9999 ? 'unlimited' : 'custom', parsed);
  }

  async function handleAdjustReferrals(
    creatorId: string,
    mode: 'deduct' | 'reset' | 'set',
    amountOrCount: number
  ) {
    setLoading(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'adjust_referrals',
          creatorId,
          mode,
          amount: amountOrCount,
          count: amountOrCount,
          demoteIfBelow: true
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Referral update failed');
      setActionMsg(
        `Referrals updated: ${json.verified_referrals_count} (Plan: ${String(json.plan).toUpperCase()}, Slots: ${json.max_pairs >= 9999 ? '∞' : json.max_pairs})`
      );
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Referral update failed');
      setLoading(false);
    }
  }

  async function handleDeleteCreator(creatorId: string, username: string) {
    if (!confirm(`Are you sure you want to permanently delete creator @${username}? This will also disconnect their active bots.`)) {
      return;
    }
    setLoading(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'delete_creator', creatorId })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      setActionMsg(`Creator @${username} deleted and active bots disconnected.`);
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setLoading(false);
    }
  }

  // Filter creators by tab & search query
  const filteredCreators = creators.filter((c) => {
    const isUnlim = Boolean(c.is_unlimited || (c.max_pairs || 0) >= 9999);
    if (tabFilter === 'free' && (c.plan !== 'free' || isUnlim)) return false;
    if (tabFilter === 'pro' && (c.plan !== 'pro' || isUnlim)) return false;
    if (tabFilter === 'unlimited' && !isUnlim) return false;
    if (tabFilter === 'banned' && !c.is_suspended) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        c.username.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.bot_name.toLowerCase().includes(q) ||
        c.owner_name.toLowerCase().includes(q) ||
        c.owner_number.toLowerCase().includes(q) ||
        (c.registration_ip && c.registration_ip.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl frosted-mint-card flex items-center justify-center">
            <ShieldAlert className="w-6 h-6 text-[#0b8d70]" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full frosted-mint-card text-[#0b8d70] mb-0.5">
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>SUPERADMIN ROOT CONSOLE</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#141d30]">MR SAQIB · System Control</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchDashboard()}
            className="glass-control h-10 px-4 rounded-full text-xs font-bold text-[#141d30] inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={onLogout}
            className="frosted-blush-card h-10 px-4 rounded-full text-xs font-bold text-rose-600 inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="frosted-mint-card rounded-2xl p-3 text-xs font-bold text-[#0b8d70] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {error && (
        <div className="frosted-blush-card rounded-2xl p-3 text-xs font-bold text-rose-600 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Platform KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <Users className="w-5 h-5 text-[#226bff] mx-auto mb-1.5" />
          <p className="text-2xl font-black text-[#141d30] tabular-nums">{stats.totalCreators}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">Total Creators</p>
        </div>

        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <Sparkles className="w-5 h-5 text-[#0ec89c] mx-auto mb-1.5" />
          <p className="text-2xl font-black text-[#0b8d70] tabular-nums">{stats.freeCreators}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">Free Accounts</p>
        </div>

        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <Crown className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
          <p className="text-2xl font-black text-amber-600 tabular-nums">{stats.proCreators}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">PRO Accounts</p>
        </div>

        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <Radio className="w-5 h-5 text-[#25d366] mx-auto mb-1.5" />
          <p className="text-2xl font-black text-[#141d30] tabular-nums">{stats.totalActiveBots}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">Active WhatsApp Bots</p>
        </div>

        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <CheckCircle2 className="w-5 h-5 text-[#226bff] mx-auto mb-1.5" />
          <p className="text-2xl font-black text-[#226bff] tabular-nums">{stats.totalReferrals}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">Total Referrals</p>
        </div>

        <div className="frosted-ios-card rounded-2xl p-4 text-center">
          <Sliders className="w-5 h-5 text-purple-600 mx-auto mb-1.5" />
          <p className="text-2xl font-black text-purple-700 tabular-nums">{stats.totalWorkers}</p>
          <p className="text-[11px] font-semibold text-[#5c708e]">Worker Nodes</p>
        </div>
      </div>

      {/* Main Dashboard Section Switcher */}
      <div className="frosted-ios-card rounded-2xl p-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => switchSectionTab('live')}
          className={`flex-1 min-w-[200px] h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
            sectionTab === 'live'
              ? 'cta-liquid-btn text-white shadow-md'
              : 'text-[#3d506b] hover:bg-white/60'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>Live Sessions &amp; Countries (Mini + Main)</span>
        </button>
        <button
          type="button"
          onClick={() => switchSectionTab('controls')}
          className={`flex-1 min-w-[180px] h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
            sectionTab === 'controls'
              ? 'cta-liquid-btn text-white shadow-md'
              : 'text-[#3d506b] hover:bg-white/60'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Master Controls (No Number)</span>
        </button>
        <button
          type="button"
          onClick={() => switchSectionTab('ping')}
          className={`flex-1 min-w-[200px] h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
            sectionTab === 'ping'
              ? 'cta-liquid-btn text-white shadow-md'
              : 'text-[#3d506b] hover:bg-white/60'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span>Global Ping &amp; Quote</span>
        </button>
        <button
          type="button"
          onClick={() => switchSectionTab('creators')}
          className={`flex-1 min-w-[200px] h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
            sectionTab === 'creators'
              ? 'cta-liquid-btn text-white shadow-md'
              : 'text-[#3d506b] hover:bg-white/60'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Creators, Quotas &amp; Cluster Setup ({creators.length})</span>
        </button>
      </div>

      {visitedTabs.live && (
        <div className={sectionTab === 'live' ? 'block' : 'hidden'}>
          <LiveSessionsCountryPanel getAuthHeaders={getAuthHeaders} />
        </div>
      )}

      {visitedTabs.controls && (
        <div className={sectionTab === 'controls' ? 'block' : 'hidden'}>
          <MasterControlsPanel
            getAuthHeaders={getAuthHeaders}
            onOpenPingTab={() => switchSectionTab('ping')}
          />
        </div>
      )}

      {visitedTabs.ping && (
        <div className={sectionTab === 'ping' ? 'block' : 'hidden'}>
          <GlobalPingConsole getAuthHeaders={getAuthHeaders} />
        </div>
      )}

      {visitedTabs.creators && (
        <div className={sectionTab === 'creators' ? 'space-y-5' : 'hidden'}>
      {/* Security & Anti-Abuse Controls */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${oneAccountPerIp ? 'frosted-mint-card text-[#0b8d70]' : 'frosted-blush-card text-rose-600'}`}>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#141d30]">
                Anti-Abuse: 1 Account Per Device / IP Rule
              </h2>
              <p className="text-xs text-[#5c708e]">
                Jab ON hoga, to ik device ya IP address par sirf ik creator account create ho sakega.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleAntiAbuse}
            disabled={loading}
            className={`h-9 px-4 rounded-xl font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition active:scale-95 ${
              oneAccountPerIp
                ? 'bg-[#0ec89c] text-white shadow-md'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            <span>{oneAccountPerIp ? 'RULE IS ACTIVE (ON)' : 'RULE IS DISABLED (OFF)'}</span>
          </button>
        </div>
      </div>

      {/* Platform Global Quota & Referral Rules Control */}
      <form onSubmit={handleSaveQuotaSettings} className="frosted-ios-card rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl frosted-mint-card text-[#226bff] flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#141d30]">
                Plan Limits &amp; Referral Quota Control
              </h2>
              <p className="text-xs text-[#5c708e]">
                Set karein ke Free users kitne bots host karein (e.g. 2, 3, 6, 10), PRO par kitne bots hon aur PRO unlock ke liye kitne referrals chahiye.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingQuotas}
            className="cta-liquid-btn h-9 px-4 rounded-xl font-bold text-xs text-white inline-flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 transition"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingQuotas ? 'Saving...' : 'Save Quota Rules'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="glass-subpanel rounded-2xl p-3">
            <label className="block text-[11px] font-extrabold text-[#3d506b] mb-1">
              Free Plan Max Bots
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={freeMaxBotsInput}
              onChange={(e) => setFreeMaxBotsInput(Math.max(0, Number(e.target.value || 0)))}
              className="frosted-input w-full h-10 px-3 rounded-xl font-mono text-sm font-black text-[#141d30]"
            />
            <p className="text-[10px] text-[#5c708e] mt-1">Default: 1 (2, 3, 6, 10 etc. rakh sakte hain)</p>
          </div>

          <div className="glass-subpanel rounded-2xl p-3">
            <label className="block text-[11px] font-extrabold text-[#3d506b] mb-1">
              PRO Plan Max Bots
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={proMaxBotsInput}
              onChange={(e) => setProMaxBotsInput(Math.max(1, Number(e.target.value || 1)))}
              className="frosted-input w-full h-10 px-3 rounded-xl font-mono text-sm font-black text-[#0b8d70]"
            />
            <p className="text-[10px] text-[#5c708e] mt-1">PRO unlock hone par kitne bot slots milein</p>
          </div>

          <div className="glass-subpanel rounded-2xl p-3">
            <label className="block text-[11px] font-extrabold text-[#3d506b] mb-1">
              Referrals Required for PRO
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={proRefsRequiredInput}
              onChange={(e) => setProRefsRequiredInput(Math.max(1, Number(e.target.value || 1)))}
              className="frosted-input w-full h-10 px-3 rounded-xl font-mono text-sm font-black text-[#226bff]"
            />
            <p className="text-[10px] text-[#5c708e] mt-1">Kitne connected referrals par PRO unlock ho</p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3d506b] cursor-pointer">
          <input
            type="checkbox"
            checked={applyQuotaToExisting}
            onChange={(e) => setApplyQuotaToExisting(e.target.checked)}
            className="w-4 h-4 rounded accent-[#226bff]"
          />
          <span>Existing Free aur PRO accounts par bhi ye nayi limit turant apply karein (Unlimited users par asar nahi hoga)</span>
        </label>
      </form>

      {/* Zero-Config Worker Cluster (120+ Dynos Auto-Wake & Bulk Registration) */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl frosted-mint-card text-[#0b8d70] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#141d30]">
                Zero-Config Heroku Cluster ({workers.length} Servers · {workers.reduce((s, w) => s + (w.max_sessions || 40), 0)} Slots)
              </h2>
              <p className="text-xs text-[#5c708e]">
                Heroku par 0 Config Vars ke saath deploy karein aur neeche 1–120+ app URLs paste kar ke 1-click mein wake &amp; register karein.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSyncWorkers}
            disabled={syncingWorkers}
            className="cta-liquid-btn h-9 px-4 rounded-xl font-bold text-xs text-white inline-flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 transition"
          >
            <Zap className={`w-3.5 h-3.5 ${syncingWorkers ? 'animate-spin' : ''}`} />
            <span>{syncingWorkers ? 'Waking & Syncing...' : 'Wake & Register Servers'}</span>
          </button>
        </div>

        <textarea
          rows={3}
          value={workerUrlsText}
          onChange={(e) => setWorkerUrlsText(e.target.value)}
          placeholder="https://sigmamini-2.herokuapp.com&#10;https://sigmamini-3.herokuapp.com (one URL per line or comma-separated — khali chhor kar click karne se sab existing/env servers wake honge)"
          className="frosted-input w-full p-3 rounded-2xl font-mono text-xs"
        />

        {workers.length > 0 && (
          <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
            {workers.map((w) => (
              <div key={w.id} className="glass-subpanel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <p className="font-bold text-[#141d30] truncate">{w.id}</p>
                  <p className="font-mono text-[10px] text-[#5c708e] truncate">{w.base_url.replace(/^https?:\/\//, '')}</p>
                </div>
                <span className="shrink-0 font-mono font-bold text-[#0b8d70]">
                  {w.active_sessions}/{w.max_sessions || 40} · {w.ram_mb || 0}M
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Creators Management Table */}
      <div className="frosted-ios-card rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#141d30] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#226bff]" />
            <span>Creators &amp; Bots Management ({filteredCreators.length})</span>
          </h2>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl glass-subpanel text-xs font-bold">
            {(['all', 'free', 'pro', 'unlimited', 'banned'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTabFilter(tab)}
                className={`px-3 py-1.5 rounded-xl uppercase tracking-wider text-[11px] cursor-pointer transition ${
                  tabFilter === tab
                    ? 'frosted-seg-active text-[#226bff] shadow-sm'
                    : 'text-[#5c708e] hover:text-[#141d30]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#5c708e] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by username, bot name, owner phone, email, or IP..."
            className="frosted-input w-full h-11 pl-10 pr-4 rounded-2xl text-xs sm:text-sm font-semibold"
          />
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto rounded-2xl border border-white/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="glass-subpanel border-b border-white/60 text-[#3d506b] font-extrabold">
                <th className="py-3 px-3.5">Creator / Bot</th>
                <th className="py-3 px-3.5">Owner Contact</th>
                <th className="py-3 px-3.5">Plan &amp; Slots</th>
                <th className="py-3 px-3.5">Referrals</th>
                <th className="py-3 px-3.5">Reg. IP</th>
                <th className="py-3 px-3.5">Status</th>
                <th className="py-3 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/60">
              {filteredCreators.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#5c708e]">
                    Koi creator record nahi mila.
                  </td>
                </tr>
              ) : (
                filteredCreators.map((c) => (
                  <tr key={c.id} className="hover:bg-white/40 transition">
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-[#141d30] flex items-center gap-1.5">
                        <span>@{c.username}</span>
                        <a
                          href={`/${c.username}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#226bff] hover:opacity-75"
                          title="Open Pairing Site"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <p className="text-[11px] text-[#526582] truncate max-w-[140px]">{c.bot_name}</p>
                    </td>

                    <td className="py-3 px-3.5">
                      <p className="font-semibold text-[#141d30]">{c.owner_name}</p>
                      <p className="font-mono text-[11px] text-[#226bff] font-bold flex items-center gap-1">
                        <Phone className="w-2.5 h-2.5" />
                        <span>{c.owner_number}</span>
                      </p>
                      <p className="text-[10px] text-[#5c708e] truncate max-w-[140px]">{c.email}</p>
                    </td>

                    <td className="py-3 px-3.5">
                      {(() => {
                        const isUnlim = Boolean(c.is_unlimited || (c.max_pairs || 0) >= 9999);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[10px] uppercase ${
                              isUnlim
                                ? 'bg-blue-500/15 text-[#226bff] border border-[#226bff]/40'
                                : c.plan === 'pro'
                                ? 'frosted-mint-card text-[#0b8d70] border border-[#0ec89c]/40'
                                : 'frosted-seg-active text-[#226bff]'
                            }`}
                          >
                            {isUnlim ? (
                              <InfinityIcon className="w-3 h-3 text-[#226bff]" />
                            ) : (
                              c.plan === 'pro' && <Crown className="w-2.5 h-2.5 text-amber-500" />
                            )}
                            {isUnlim ? `UNLIMITED · ${c.activeBotsCount}/∞` : `${c.plan} · ${c.activeBotsCount}/${c.max_pairs}`}
                          </span>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-3.5">
                      <div className="space-y-1">
                        <span className="font-bold text-[#0b8d70] tabular-nums block">
                          {c.verified_referrals_count} / {proRefsRequiredInput}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleAdjustReferrals(c.id, 'deduct', 1)}
                            className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold hover:bg-rose-200 cursor-pointer"
                            title="Deduct 1 referral"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustReferrals(c.id, 'deduct', 5)}
                            className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold hover:bg-rose-200 cursor-pointer"
                            title="Deduct 5 referrals"
                          >
                            -5
                          </button>
                          {c.verified_referrals_count > 0 && (
                            <button
                              type="button"
                              onClick={() => handleAdjustReferrals(c.id, 'reset', 0)}
                              className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[9px] font-extrabold hover:bg-slate-300 cursor-pointer inline-flex items-center gap-0.5"
                              title="Reset referrals to 0"
                            >
                              <MinusCircle className="w-2.5 h-2.5" />0
                            </button>
                          )}
                        </div>
                        {c.referred_by && (
                          <p className="text-[10px] text-[#5c708e]">ref: @{c.referred_by}</p>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3.5 font-mono text-[11px] text-[#5c708e]">
                      {c.registration_ip || 'N/A'}
                    </td>

                    <td className="py-3 px-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          c.is_suspended
                            ? 'frosted-blush-card text-rose-600'
                            : 'frosted-mint-card text-[#0b8d70]'
                        }`}
                      >
                        {c.is_suspended ? 'BANNED' : 'ACTIVE'}
                      </span>
                    </td>

                    <td className="py-3 px-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {/* Plan Toggle Button (Free <-> PRO) */}
                        <button
                          type="button"
                          onClick={() => handleSetPlan(c.id, c.plan === 'pro' ? 'free' : 'pro')}
                          className={`h-7 px-2.5 rounded-lg text-[10px] font-bold cursor-pointer transition active:scale-95 ${
                            c.plan === 'pro'
                              ? 'frosted-blush-card text-amber-800'
                              : 'frosted-mint-card text-[#0b8d70]'
                          }`}
                          title={c.plan === 'pro' ? `Demote to Free (${freeMaxBotsInput})` : `Upgrade to PRO (${proMaxBotsInput})`}
                        >
                          {c.plan === 'pro' ? `To Free (${freeMaxBotsInput})` : `To PRO (${proMaxBotsInput})`}
                        </button>

                        {/* Unlimited Toggle Button */}
                        <button
                          type="button"
                          onClick={() =>
                            handleSetPlan(
                              c.id,
                              c.is_unlimited || (c.max_pairs || 0) >= 9999 ? 'pro' : 'unlimited'
                            )
                          }
                          className={`h-7 px-2 rounded-lg text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-1 transition active:scale-95 ${
                            c.is_unlimited || (c.max_pairs || 0) >= 9999
                              ? 'bg-[#226bff] text-white shadow-xs'
                              : 'glass-control text-[#226bff]'
                          }`}
                          title="Grant Unlimited Bot Slots"
                        >
                          <InfinityIcon className="w-3 h-3" />
                          <span>{c.is_unlimited || (c.max_pairs || 0) >= 9999 ? 'Unlim' : '∞'}</span>
                        </button>

                        {/* Custom Slots Button */}
                        <button
                          type="button"
                          onClick={() => handleCustomSlots(c.id, c.max_pairs, c.username)}
                          className="h-7 px-2 rounded-lg glass-control text-[#141d30] text-[10px] font-bold cursor-pointer transition active:scale-95"
                          title="Set Custom Bot Limit"
                        >
                          Slots
                        </button>

                        {/* Suspension Toggle Button */}
                        <button
                          type="button"
                          onClick={() => handleToggleSuspension(c.id, c.is_suspended)}
                          className={`h-7 px-2.5 rounded-lg text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 transition active:scale-95 ${
                            c.is_suspended
                              ? 'frosted-mint-card text-[#0b8d70]'
                              : 'frosted-blush-card text-rose-600'
                          }`}
                        >
                          {c.is_suspended ? <CheckCircle2 className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          <span>{c.is_suspended ? 'Unban' : 'Ban'}</span>
                        </button>

                        {/* Delete Creator Button */}
                        <button
                          type="button"
                          onClick={() => handleDeleteCreator(c.id, c.username)}
                          className="h-7 w-7 rounded-lg frosted-blush-card text-rose-600 flex items-center justify-center hover:bg-rose-100 cursor-pointer transition active:scale-95"
                          title="Delete Creator"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}
    </div>
  );
}
