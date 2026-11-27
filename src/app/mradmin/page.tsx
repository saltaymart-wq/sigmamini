'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import {
  ShieldAlert,
  Users,
  Crown,
  Sparkles,
  Radio,
  Search,
  Lock,
  Loader2,
  RefreshCw,
  Ban,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Sliders,
  LogIn
} from 'lucide-react';

interface CreatorItem {
  id: string;
  username: string;
  email: string;
  bot_name: string;
  owner_name: string;
  owner_number: string;
  plan: string;
  max_pairs: number;
  verified_referrals_count: number;
  referred_by: string | null;
  is_suspended: boolean;
  registration_ip?: string;
  activeBotsCount: number;
  created_at: string;
}

interface StatsData {
  totalCreators: number;
  freeCreators: number;
  proCreators: number;
  bannedCreators: number;
  totalActiveBots: number;
  totalReferrals: number;
  totalWorkers: number;
}

export default function MasterAdminPage() {
  const [masterKey, setMasterKey] = useState('');
  const [isAuthed, setIsAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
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
  const [creators, setCreators] = useState<CreatorItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [tabFilter, setTabFilter] = useState<'all' | 'free' | 'pro' | 'banned'>('all');

  const fetchDashboard = useCallback(async (keyToUse?: string) => {
    setLoading(true);
    setError('');
    setActionMsg('');
    try {
      const activeKey = keyToUse || masterKey || (typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '');
      const headers: Record<string, string> = {};

      if (activeKey) {
        headers['x-master-key'] = activeKey;
      }

      // Also check if logged in via Supabase
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      if (sess.session?.access_token) {
        headers['Authorization'] = `Bearer ${sess.session.access_token}`;
      }

      const res = await fetch('/api/admin/mradmin', { headers });
      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Access denied.');
      }

      setIsAuthed(true);
      if (activeKey && typeof window !== 'undefined') {
        localStorage.setItem('sigma_mradmin_key', activeKey);
      }

      setStats(json.stats);
      setOneAccountPerIp(json.settings.oneAccountPerIp);
      setCreators(json.creators || []);
    } catch (err: unknown) {
      setIsAuthed(false);
      setError(err instanceof Error ? err.message : 'Authentication required.');
    } finally {
      setLoading(false);
      setCheckingAuth(false);
    }
  }, [masterKey]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sigma_mradmin_key') || '';
      if (saved) {
        setMasterKey(saved);
        fetchDashboard(saved);
        return;
      }
    }
    fetchDashboard();
  }, [fetchDashboard]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!masterKey.trim()) {
      setError('Please enter Master Admin Key.');
      return;
    }
    fetchDashboard(masterKey.trim());
  }

  function handleLogout() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('sigma_mradmin_key');
    }
    setMasterKey('');
    setIsAuthed(false);
  }

  async function handleToggleAntiAbuse() {
    const nextVal = !oneAccountPerIp;
    setLoading(true);
    try {
      const activeKey = masterKey || (typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '');
      const res = await fetch('/api/admin/mradmin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-master-key': activeKey
        },
        body: JSON.stringify({ action: 'toggle_antiabuse', enabled: nextVal })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      setOneAccountPerIp(nextVal);
      setActionMsg(`1 Account Per Device / IP policy ${nextVal ? 'ENABLED' : 'DISABLED'} successfully!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update anti-abuse');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleSuspend(creatorId: string, currentSuspended: boolean) {
    const nextVal = !currentSuspended;
    setLoading(true);
    try {
      const activeKey = masterKey || (typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '');
      const res = await fetch('/api/admin/mradmin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-master-key': activeKey
        },
        body: JSON.stringify({ action: 'toggle_suspension', creatorId, suspend: nextVal })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Action failed');
      setActionMsg(`Creator ${nextVal ? 'BANNED / SUSPENDED' : 'UNBANNED / ACTIVATED'}!`);
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
      setLoading(false);
    }
  }

  async function handleSetPlan(creatorId: string, plan: 'free' | 'pro') {
    setLoading(true);
    try {
      const activeKey = masterKey || (typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '');
      const maxPairs = plan === 'pro' ? 8 : 1;
      const res = await fetch('/api/admin/mradmin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-master-key': activeKey
        },
        body: JSON.stringify({ action: 'set_plan', creatorId, plan, maxPairs })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Plan change failed');
      setActionMsg(`Plan updated to ${plan.toUpperCase()} (${maxPairs} Slots)!`);
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Plan change failed');
      setLoading(false);
    }
  }

  async function handleDeleteCreator(creatorId: string, username: string) {
    if (!confirm(`Are you sure you want to permanently delete creator @${username}? This cannot be undone.`)) {
      return;
    }
    setLoading(true);
    try {
      const activeKey = masterKey || (typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '');
      const res = await fetch('/api/admin/mradmin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-master-key': activeKey
        },
        body: JSON.stringify({ action: 'delete_creator', creatorId })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      setActionMsg(`Creator @${username} deleted.`);
      fetchDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setLoading(false);
    }
  }

  // Filter creators
  const filteredCreators = creators.filter((c) => {
    if (tabFilter === 'free' && c.plan !== 'free') return false;
    if (tabFilter === 'pro' && c.plan !== 'pro') return false;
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

  if (checkingAuth) {
    return (
      <PortalShell compact>
        <div className="py-24 text-center">
          <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-[#5c708e]">Checking Master Admin Permissions...</p>
        </div>
      </PortalShell>
    );
  }

  if (!isAuthed) {
    return (
      <PortalShell compact>
        <div className="max-w-md mx-auto frosted-ios-card rounded-[28px] p-7 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl frosted-mint-card flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#0b8d70]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[#141d30]">Master Admin Console</h1>
            <p className="text-xs text-[#526582] mt-1">
              Superadmin access required. Enter Master Admin Key or log in as superadmin email.
            </p>
          </div>

          {error && (
            <div className="frosted-blush-card rounded-2xl p-3 text-xs font-bold text-rose-600">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3 pt-2 text-left">
            <div>
              <label className="block text-xs font-bold text-[#3d506b] mb-1">Master Admin Key</label>
              <input
                type="password"
                value={masterKey}
                onChange={(e) => setMasterKey(e.target.value)}
                placeholder="Enter master key (saqibmaster242)..."
                className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-sm font-semibold"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="cta-liquid-btn w-full h-11 rounded-2xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Enter Master Admin</span>
            </button>
          </form>

          <p className="text-[11px] text-[#5c708e] pt-2">
            Tip: Default master key is configured as <code className="font-mono font-bold text-[#141d30]">saqibmaster242</code> or your cluster secret.
          </p>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell brandName="Master Admin">
      <div className="space-y-5">
        {/* Top Header */}
        <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-3">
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
              className="glass-control h-10 px-4 rounded-full text-xs font-bold text-[#141d30] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleLogout}
              className="frosted-blush-card h-10 px-4 rounded-full text-xs font-bold text-rose-600 inline-flex items-center gap-1.5 cursor-pointer"
            >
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
            <p className="text-[11px] font-semibold text-[#5c708e]">Verified Referrals</p>
          </div>

          <div className="frosted-ios-card rounded-2xl p-4 text-center">
            <Ban className="w-5 h-5 text-rose-500 mx-auto mb-1.5" />
            <p className="text-2xl font-black text-rose-600 tabular-nums">{stats.bannedCreators}</p>
            <p className="text-[11px] font-semibold text-[#5c708e]">Banned / Suspended</p>
          </div>
        </div>

        {/* Anti-Abuse & Security Controller */}
        <section className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${oneAccountPerIp ? 'frosted-mint-card text-[#0b8d70]' : 'frosted-blush-card text-rose-600'}`}>
                {oneAccountPerIp ? <ShieldCheck className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#141d30]">
                  1 Account Per Device / IP Restriction
                </h2>
                <p className="text-xs text-[#526582]">
                  Agar ON ho, to ek IP address ya device fingerprint se sirf ek hi account register ho sakta hai. Second account par error aayega.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAntiAbuse}
              disabled={loading}
              className={`h-11 px-6 rounded-full font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer transition shadow-md active:scale-95 ${
                oneAccountPerIp
                  ? 'bg-gradient-to-r from-[#0ec89c] to-[#0b8d70] text-white shadow-emerald-500/20'
                  : 'bg-gradient-to-r from-rose-500 to-rose-600 text-white shadow-rose-500/20'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>STATUS: {oneAccountPerIp ? 'ACTIVE (ENFORCED)' : 'DISABLED (ALLOW ALL)'}</span>
            </button>
          </div>
        </section>

        {/* Creators Table Section */}
        <section className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#141d30]">
                Registered Creators & Tenants ({filteredCreators.length})
              </h2>
              <p className="text-xs text-[#526582]">
                Platform ke tamam users ko manage karein, ban/unban karein ya PRO me upgrade karein.
              </p>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 p-1 rounded-2xl glass-subpanel text-xs font-bold">
              {(['all', 'free', 'pro', 'banned'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTabFilter(t)}
                  className={`h-8 px-3 rounded-xl transition cursor-pointer capitalize ${
                    tabFilter === t
                      ? 'frosted-seg-active shadow-sm border border-white text-[#141d30]'
                      : 'text-[#5c708e] hover:text-[#141d30]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#5c708e] absolute left-3.5 top-3.5" />
            <input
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
                  <th className="py-3 px-3.5">Plan & Slots</th>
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
                        <p className="font-mono text-[11px] text-[#526582]">{c.owner_number}</p>
                        <p className="text-[10px] text-[#5c708e] truncate max-w-[140px]">{c.email}</p>
                      </td>

                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[10px] uppercase ${
                            c.plan === 'pro'
                              ? 'frosted-mint-card text-[#0b8d70] border border-[#0ec89c]/40'
                              : 'frosted-seg-active text-[#226bff]'
                          }`}
                        >
                          {c.plan === 'pro' && <Crown className="w-2.5 h-2.5 text-amber-500" />}
                          {c.plan} · {c.activeBotsCount}/{c.max_pairs}
                        </span>
                      </td>

                      <td className="py-3 px-3.5">
                        <span className="font-bold text-[#0b8d70] tabular-nums">
                          {c.verified_referrals_count} / 15
                        </span>
                        {c.referred_by && (
                          <p className="text-[10px] text-[#5c708e]">ref: @{c.referred_by}</p>
                        )}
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
                        <div className="inline-flex items-center gap-1.5">
                          {/* Plan Toggle Button */}
                          <button
                            type="button"
                            onClick={() => handleSetPlan(c.id, c.plan === 'pro' ? 'free' : 'pro')}
                            className="p-1.5 rounded-lg frosted-seg-active text-amber-600 hover:brightness-95 cursor-pointer"
                            title={c.plan === 'pro' ? 'Downgrade to Free (1 Slot)' : 'Upgrade to PRO (8 Slots)'}
                          >
                            <Crown className="w-3.5 h-3.5" />
                          </button>

                          {/* Suspend / Ban Button */}
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(c.id, c.is_suspended)}
                            className={`p-1.5 rounded-lg cursor-pointer transition ${
                              c.is_suspended
                                ? 'frosted-mint-card text-[#0b8d70] hover:brightness-95'
                                : 'frosted-blush-card text-rose-600 hover:brightness-95'
                            }`}
                            title={c.is_suspended ? 'Unban Account' : 'Ban / Suspend Account'}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>

                          {/* Open Admin Studio */}
                          <Link
                            href={`/admin${c.username}`}
                            target="_blank"
                            className="p-1.5 rounded-lg glass-subpanel text-[#226bff] hover:brightness-95"
                            title="Open Creator Studio"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          {/* Delete Creator */}
                          <button
                            type="button"
                            onClick={() => handleDeleteCreator(c.id, c.username)}
                            className="p-1.5 rounded-lg frosted-blush-card text-rose-700 hover:brightness-90 cursor-pointer"
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalShell>
  );
}
