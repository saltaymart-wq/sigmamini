'use client';

import { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { ImageKitUploader } from '@/components/ImageKitUploader';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { Copy, Check, Crown, Lock, Trash2, Loader2, Save, RefreshCw, ExternalLink } from 'lucide-react';

interface CreatorData {
  id: string;
  username: string;
  email: string;
  bot_name: string;
  owner_name: string;
  owner_number: string;
  menu_pic_url: string;
  channel_link: string;
  channel_jid: string;
  plan: string;
  max_pairs: number;
  verified_referrals_count: number;
  activePairs: number;
}

interface BotItem {
  id: string;
  maskedPhone: string;
  worker_node_id: string | null;
  status: string;
  last_connected_at: string | null;
}

interface RefItem {
  id: string;
  maskedPhone: string;
  botSource: string;
  verifiedAt: string;
}

export default function CreatorAdminPage({
  params
}: {
  params: Promise<{ username: string }>;
}) {
  const resolved = use(params);
  const slug = String(resolved.username || '').toLowerCase().replace(/^admin/i, '');

  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState('');
  const [creator, setCreator] = useState<CreatorData | null>(null);
  const [bots, setBots] = useState<BotItem[]>([]);
  const [referrals, setReferrals] = useState<RefItem[]>([]);

  const [botName, setBotName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerNumber, setOwnerNumber] = useState('');
  const [menuPicUrl, setMenuPicUrl] = useState('');
  const [channelLink, setChannelLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setAuthRequired(true);
        return;
      }
      setAuthRequired(false);

      const res = await fetch(`/api/creators/${encodeURIComponent(slug)}?private=1`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (res.status === 401 || res.status === 403) {
        setError(json.error || 'Is admin dashboard ke liye sahi owner account se login karein.');
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Dashboard load failed.');
      }

      const c: CreatorData = json.creator;
      setCreator(c);
      setBots(json.bots || []);
      setReferrals(json.referrals || []);
      setBotName(c.bot_name || '');
      setOwnerName(c.owner_name || '');
      setOwnerNumber(c.owner_number || '');
      setMenuPicUrl(c.menu_pic_url || '');
      setChannelLink(c.channel_link || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    setError('');
    try {
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error('Login expired.');

      let resolvedJid = '';
      if (channelLink.trim()) {
        const chRes = await fetch('/api/resolve-channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelLink })
        });
        const chData = await chRes.json();
        if (chData?.jid) resolvedJid = chData.jid;
      }

      const res = await fetch(`/api/creators/${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          botName,
          ownerName,
          ownerNumber,
          menuPicUrl,
          channelLink,
          ...(resolvedJid ? { channelJid: resolvedJid } : {})
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Save failed.');
      setSaveMsg('✅ Settings saved & synced to live bot workers!');
      loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save error.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect(botId: string) {
    try {
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;
      await fetch('/api/tenant/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ botId })
      });
      loadDashboard();
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <PortalShell>
        <div className="py-24 text-center">
          <Loader2 className="w-8 h-8 text-sky-400 animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-400">Loading creator dashboard...</p>
        </div>
      </PortalShell>
    );
  }

  if (authRequired) {
    return (
      <PortalShell>
        <div className="max-w-md mx-auto text-center rounded-3xl border border-slate-800 bg-slate-900/75 p-8 space-y-4">
          <Lock className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-xl font-black text-white">Creator Login Required</h1>
          <p className="text-xs text-slate-400">
            <code>/admin{slug}</code> access karne ke liye apne Creator Email/Password se login karein.
          </p>
          <Link href="/login" className="inline-block px-6 py-3 rounded-xl bg-sky-500 text-white font-bold text-sm">
            Login Now
          </Link>
        </div>
      </PortalShell>
    );
  }

  if (!creator) {
    return (
      <PortalShell>
        <div className="max-w-lg mx-auto rounded-3xl border border-rose-500/35 bg-rose-500/10 p-6 text-sm text-rose-200">
          ❌ {error || 'Dashboard inaccessible.'}
        </div>
      </PortalShell>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://sigmamini.vercel.app');
  const refUrl = `${origin}/${creator.username}?refq=${creator.username}`;
  const pct = Math.min(100, Math.round((creator.verified_referrals_count / 15) * 100));
  const isPro = creator.plan === 'pro' && creator.max_pairs > 0;

  return (
    <PortalShell brandName={`${creator.bot_name} Admin`}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/25 mb-2">
              {isPro ? <Crown className="w-3.5 h-3.5 text-amber-400" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isPro ? `PRO PLAN (${creator.activePairs}/${creator.max_pairs} Bots)` : 'FREE PLAN (0 Bots — Earn 15 Refs)'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">@{creator.username} Admin Studio</h1>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadDashboard} className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <Link href={`/${creator.username}`} className="px-4 py-2.5 rounded-xl bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <span>View Pair Site</span> <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Referral Unlock Card */}
        <section className="rounded-3xl border border-emerald-500/25 bg-slate-900/75 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-lg font-bold text-white">Verified Referral Progress ({creator.verified_referrals_count} / 15)</h2>
              <p className="text-xs text-slate-400">
                Jab 15 unique log aapke link se Main Bot ya Mini Bot par WhatsApp connect kar lein, to 8 PRO bot slots auto-unlock honge!
              </p>
            </div>
            <span className="text-lg font-black text-emerald-400">{pct}%</span>
          </div>
          <div className="h-3 rounded-full bg-slate-800 overflow-hidden mb-4">
            <div className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-950/90 border border-slate-800 p-3">
            <code className="flex-1 text-xs sm:text-sm font-mono text-sky-300 truncate">{refUrl}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(refUrl).then(() => {
                  setCopiedRef(true);
                  setTimeout(() => setCopiedRef(false), 1800);
                }).catch(() => {});
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRef ? 'Copied!' : 'Copy Referral Link'}</span>
            </button>
          </div>
        </section>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Edit Branding */}
          <form onSubmit={handleSaveBranding} className="rounded-3xl border border-sky-500/20 bg-slate-900/75 p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Bot Branding &amp; Settings</h2>
            {error && <p className="text-xs text-rose-400">❌ {error}</p>}
            {saveMsg && <p className="text-xs text-emerald-400">{saveMsg}</p>}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Bot Name</label>
              <input value={botName} onChange={(e) => setBotName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Owner Name</label>
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Owner WhatsApp Number</label>
              <input value={ownerNumber} onChange={(e) => setOwnerNumber(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-white text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Channel Link (View Channel)</label>
              <input value={channelLink} onChange={(e) => setChannelLink(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-white text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Menu Picture (ImageKit CDN)</label>
              <ImageKitUploader currentUrl={menuPicUrl} onUploaded={setMenuPicUrl} />
            </div>
            <button type="submit" disabled={saving} className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save &amp; Sync Live Bots</span>
            </button>
          </form>

          {/* Paired Bots + Referrals History */}
          <div className="space-y-6">
            <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-6">
              <h2 className="text-lg font-bold text-white mb-3">Hosted Bot Slots ({creator.activePairs} / {creator.max_pairs})</h2>
              {bots.length === 0 ? (
                <p className="text-xs text-slate-400">Abhi koi WhatsApp number hosted nahi hai.</p>
              ) : (
                <div className="space-y-2.5">
                  {bots.map((b) => (
                    <div key={b.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-mono font-bold text-white">{b.maskedPhone}</p>
                        <p className="text-[11px] text-slate-400">
                          Status: <span className={b.status === 'connected' ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>{b.status}</span> • Node: {b.worker_node_id || 'auto'}
                        </p>
                      </div>
                      {b.status !== 'disconnected' && (
                        <button
                          type="button"
                          onClick={() => handleDisconnect(b.id)}
                          className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                          title="Disconnect Bot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-6">
              <h2 className="text-lg font-bold text-white mb-3">Recent Connected Referrals</h2>
              {referrals.length === 0 ? (
                <p className="text-xs text-slate-400">Abhi koi verified connected referral nahi mila.</p>
              ) : (
                <div className="space-y-2">
                  {referrals.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-2">
                      <span className="font-mono text-slate-200">{r.maskedPhone}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase font-bold text-[10px]">
                        {r.botSource} connected
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
