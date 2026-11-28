'use client';

import { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { ImageKitUploader } from '@/components/ImageKitUploader';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { Copy, Check, Crown, Sparkles, Trash2, Loader2, Save, RefreshCw, ExternalLink, Lock, Image as ImageIcon, X, Settings, LayoutDashboard, Infinity as InfinityIcon, Globe } from 'lucide-react';
import { FaFacebook, FaTiktok, FaInstagram, FaYoutube, FaGlobe, FaWhatsapp } from 'react-icons/fa6';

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
  channel_name?: string;
  social_platform?: string;
  social_link?: string;
  social_label?: string;
  wallpaper_url?: string;
  plan: string;
  max_pairs: number;
  is_unlimited?: boolean;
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

  // Form State
  const [botName, setBotName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerNumber, setOwnerNumber] = useState('');
  const [menuPicUrl, setMenuPicUrl] = useState('');
  
  // WhatsApp Channel (Separate dedicated field)
  const [channelLink, setChannelLink] = useState('');

  // Web Settings (Social Button & Wallpaper)
  const [socialPlatform, setSocialPlatform] = useState('website');
  const [socialLink, setSocialLink] = useState('');
  const [socialLabel, setSocialLabel] = useState('');
  const [wallpaperUrl, setWallpaperUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'bot_settings' | 'web_settings'>('overview');
  const [quotaSettings, setQuotaSettings] = useState({ freeMaxBots: 1, proMaxBots: 8, proReferralsRequired: 15 });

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
        setError(json.error || 'Apne sahi owner account se login karein.');
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Dashboard load failed.');
      }

      const c: CreatorData = json.creator;
      setCreator(c);
      if (json.quotaSettings) {
        setQuotaSettings({
          freeMaxBots: Number(json.quotaSettings.freeMaxBots ?? 1),
          proMaxBots: Number(json.quotaSettings.proMaxBots ?? 8),
          proReferralsRequired: Number(json.quotaSettings.proReferralsRequired ?? 15)
        });
      }
      setBots(json.bots || []);
      setReferrals(json.referrals || []);
      setBotName(c.bot_name || '');
      setOwnerName(c.owner_name || '');
      setOwnerNumber(c.owner_number || '');
      setMenuPicUrl(c.menu_pic_url || '');
      setChannelLink(c.channel_link || '');
      setSocialPlatform(c.social_platform || 'website');
      setSocialLink(c.social_link || '');
      setSocialLabel(c.social_label || '');
      setWallpaperUrl(c.wallpaper_url || '');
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
          channelName: 'View Channel',
          ...(resolvedJid ? { channelJid: resolvedJid } : {})
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Save failed.');
      setSaveMsg('Bot settings saved & synced live!');
      loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save error.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveWebSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    setError('');
    try {
      const supabase = getSupabaseBrowser();
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error('Login expired.');

      const res = await fetch(`/api/creators/${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          socialPlatform,
          socialLink,
          socialLabel,
          wallpaperUrl
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Web settings save failed.');
      setSaveMsg('Web settings saved & synced live!');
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
      <PortalShell compact>
        <div className="py-20 text-center">
          <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-[#5c708e]">Loading bot studio...</p>
        </div>
      </PortalShell>
    );
  }

  if (authRequired) {
    return (
      <PortalShell compact>
        <div className="frosted-ios-card rounded-[28px] p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl frosted-mint-card flex items-center justify-center">
            <Lock className="w-6 h-6 text-[#0b8d70]" />
          </div>
          <h1 className="text-xl font-black text-[#141d30]">Creator Login Required</h1>
          <p className="text-xs text-[#526582]">
            Apne @{slug} bot ko manage karne ke liye email/password se sign in karein.
          </p>
          <Link href="/create" className="cta-liquid-btn inline-flex items-center justify-center h-11 px-6 rounded-2xl text-white font-bold text-sm">
            Login / Account
          </Link>
        </div>
      </PortalShell>
    );
  }

  if (!creator) {
    return (
      <PortalShell compact>
        <div className="frosted-blush-card rounded-[24px] p-6 text-sm font-semibold text-[#9a2b37]">
          {error || 'Dashboard inaccessible.'}
        </div>
      </PortalShell>
    );
  }

  const refUrl = `https://mrsaqib.me/bot?ref=${creator.username}`;
  const isUnlimited = Boolean(creator.is_unlimited || (creator.max_pairs || 0) >= 9999);
  const pct = isUnlimited
    ? 100
    : Math.min(100, Math.round((creator.verified_referrals_count / Math.max(1, quotaSettings.proReferralsRequired)) * 100));
  const isPro = creator.plan === 'pro' || isUnlimited;

  return (
    <PortalShell brandName={`${creator.bot_name} Studio`}>
      <div className="space-y-4 sm:space-y-5">
        <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full frosted-mint-card text-[#0b8d70] mb-1.5">
              {isUnlimited ? (
                <InfinityIcon className="w-3.5 h-3.5 text-[#226bff]" />
              ) : isPro ? (
                <Crown className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {isUnlimited
                  ? `UNLIMITED · ${creator.activePairs}/∞ Bots`
                  : isPro
                  ? `PRO · ${creator.activePairs}/${creator.max_pairs} Bots`
                  : `FREE · ${creator.activePairs}/${creator.max_pairs ?? quotaSettings.freeMaxBots} ${(creator.max_pairs ?? quotaSettings.freeMaxBots) === 1 ? 'Slot' : 'Slots'}`}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#141d30]">@{creator.username} Studio</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSaveMsg('');
                setActiveTab(activeTab === 'bot_settings' ? 'overview' : 'bot_settings');
              }}
              className={`h-10 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === 'bot_settings'
                  ? 'frosted-seg-active text-[#226bff] shadow-sm'
                  : 'glass-control text-[#141d30]'
              }`}
            >
              {activeTab === 'bot_settings' ? <LayoutDashboard className="w-3.5 h-3.5" /> : <Settings className="w-3.5 h-3.5" />}
              <span>{activeTab === 'bot_settings' ? 'Dashboard' : 'Bot Settings'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveMsg('');
                setActiveTab(activeTab === 'web_settings' ? 'overview' : 'web_settings');
              }}
              className={`h-10 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === 'web_settings'
                  ? 'frosted-seg-active text-[#0b8d70] shadow-sm'
                  : 'glass-control text-[#141d30]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{activeTab === 'web_settings' ? 'Dashboard' : 'Web Settings'}</span>
            </button>
            <button onClick={loadDashboard} className="glass-control h-10 px-3.5 rounded-full text-xs font-bold text-[#141d30] inline-flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <a
              href={`/${creator.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="cta-liquid-btn h-10 px-4 rounded-full text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span>Pair Site</span> <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Clean 3-Tab Navigation: Bots, Bot Settings, and Web Settings */}
        <div className="frosted-segmented p-1 rounded-full grid grid-cols-3 gap-1 max-w-xl">
          <button
            type="button"
            onClick={() => {
              setSaveMsg('');
              setActiveTab('overview');
            }}
            className={`h-10 rounded-full text-[11px] sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              activeTab === 'overview' ? 'frosted-seg-active text-[#141d30]' : 'text-[#4c607e]'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Bots &amp; Referrals</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveMsg('');
              setActiveTab('bot_settings');
            }}
            className={`h-10 rounded-full text-[11px] sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              activeTab === 'bot_settings' ? 'frosted-seg-active text-[#226bff]' : 'text-[#4c607e]'
            }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Bot Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveMsg('');
              setActiveTab('web_settings');
            }}
            className={`h-10 rounded-full text-[11px] sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              activeTab === 'web_settings' ? 'frosted-seg-active text-[#0b8d70]' : 'text-[#4c607e]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Web Settings</span>
          </button>
        </div>

        {activeTab === 'overview' && (
          <>
            <section className="frosted-mint-card rounded-[28px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#141d30]">
                    {isUnlimited
                      ? `Unlimited PRO Access Active (Referrals: ${creator.verified_referrals_count})`
                      : `Referral Progress (${creator.verified_referrals_count} / ${quotaSettings.proReferralsRequired})`}
                  </h2>
                  <p className="text-xs text-[#455a76]">
                    {isUnlimited
                      ? 'Master Admin ne aapke account par Unlimited Bot hosting enable kar di hai.'
                      : `Apna referral link (mrsaqib.me/bot) share karein — ${quotaSettings.proReferralsRequired} verified bot connections par ${quotaSettings.proMaxBots} PRO bots unlock ho jate hain.`}
                  </p>
                </div>
                <span className="text-base font-black text-[#0b8d70]">{isUnlimited ? '∞' : `${pct}%`}</span>
              </div>
              <div className="h-2.5 rounded-full bg-white/70 overflow-hidden border border-white/90">
                <div className="h-full bg-gradient-to-r from-[#226bff] to-[#0ec89c] transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex flex-wrap items-center gap-2 glass-subpanel rounded-2xl p-2.5">
                <code className="flex-1 text-xs font-mono font-semibold text-[#141d30] truncate px-1">{refUrl}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(refUrl).then(() => {
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 1800);
                    }).catch(() => {});
                  }}
                  className="px-3.5 py-2 rounded-full frosted-seg-active font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedRef ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
            </section>

            {/* Quick Settings Shortcut Banner */}
            <div className="frosted-ios-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-extrabold text-[#141d30]">
                  Bot ya Pair Website Customize Karna Hai?
                </p>
                <p className="text-[11px] text-[#526582]">
                  Bot Name, Number, Menu Pic, Channel ke liye <strong>Bot Settings</strong> aur Social Link / Wallpaper ke liye <strong>Web Settings</strong> open karein.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('bot_settings')}
                  className="cta-liquid-btn h-10 px-4 rounded-full text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Bot Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('web_settings')}
                  className="glass-control h-10 px-4 rounded-full text-[#141d30] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#0b8d70]" />
                  <span>Web Settings</span>
                </button>
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-4 sm:gap-5 items-start">
              <section className="frosted-ios-card rounded-[28px] p-5 sm:p-6">
                <h2 className="text-base font-extrabold text-[#141d30] mb-3">
                  Hosted Bots ({creator.activePairs} / {isUnlimited ? '∞' : (creator.max_pairs ?? quotaSettings.freeMaxBots)})
                </h2>
                {bots.length === 0 ? (
                  <p className="text-xs text-[#5c708e]">Abhi koi WhatsApp number hosted nahi hai.</p>
                ) : (
                  <div className="space-y-2.5">
                    {bots.map((b) => (
                      <div key={b.id} className="glass-subpanel rounded-2xl p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-mono font-bold text-[#141d30]">{b.maskedPhone}</p>
                          <p className="text-[11px] text-[#526582]">
                            Status: <span className={b.status === 'connected' ? 'text-[#0b8d70] font-bold' : 'text-amber-600 font-semibold'}>{b.status}</span> · {b.worker_node_id || 'mini-1'}
                          </p>
                        </div>
                        {b.status !== 'disconnected' && (
                          <button
                            type="button"
                            onClick={() => handleDisconnect(b.id)}
                            className="p-2 rounded-xl frosted-blush-card text-rose-600 hover:brightness-95 cursor-pointer"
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

              <section className="frosted-ios-card rounded-[28px] p-5 sm:p-6">
                <h2 className="text-base font-extrabold text-[#141d30] mb-3">Recent Referrals</h2>
                {referrals.length === 0 ? (
                  <p className="text-xs text-[#5c708e]">Abhi koi verified connected referral nahi mila.</p>
                ) : (
                  <div className="space-y-2">
                    {referrals.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs border-b border-white/70 pb-2">
                        <span className="font-mono font-semibold text-[#141d30]">{r.maskedPhone}</span>
                        <span className="px-2.5 py-0.5 rounded-full frosted-mint-card text-[#0b8d70] uppercase font-bold text-[10px]">
                          {r.botSource} connected
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {activeTab === 'bot_settings' && (
          <form onSubmit={handleSaveBranding} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4 max-w-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#226bff]" />
                <h2 className="text-base font-extrabold text-[#141d30]">Bot Settings</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="glass-control h-8 px-3 rounded-full text-[11px] font-bold text-[#141d30] cursor-pointer"
              >
                Back to Bots
              </button>
            </div>
            {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            {saveMsg && <p className="text-xs font-bold text-[#0b8d70]">{saveMsg}</p>}

            {/* Basic Info */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#3d506b] mb-1">Bot Name</label>
                <input value={botName} onChange={(e) => setBotName(e.target.value)} className="frosted-input w-full h-11 px-3.5 rounded-2xl text-sm font-semibold" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3d506b] mb-1">Owner Name</label>
                <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="frosted-input w-full h-11 px-3.5 rounded-2xl text-sm font-semibold" />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3d506b] mb-1">Owner WhatsApp Number</label>
                <input value={ownerNumber} onChange={(e) => setOwnerNumber(e.target.value)} className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-sm font-semibold" />
              </div>
            </div>

            {/* Official WhatsApp Channel (Separated Below!) */}
            <div className="space-y-2 pt-2 border-t border-white/60">
              <div className="flex items-center gap-2">
                <FaWhatsapp className="w-4 h-4 text-[#25d366]" />
                <label className="block text-xs font-bold text-[#3d506b]">
                  Official WhatsApp Channel (Bot Newsletter)
                </label>
              </div>
              <p className="text-[11px] text-[#5c708e]">
                Bot ke WhatsApp Menu aur Pairing Page par official channel badge ke liye channel link enter karein:
              </p>
              <input
                value={channelLink}
                onChange={(e) => setChannelLink(e.target.value)}
                placeholder="https://whatsapp.com/channel/0029Va..."
                className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-xs sm:text-sm font-semibold"
              />
            </div>

            {/* Menu Picture */}
            <div className="pt-2 border-t border-white/60">
              <label className="block text-xs font-bold text-[#3d506b] mb-1">Bot Menu Profile Picture</label>
              <ImageKitUploader currentUrl={menuPicUrl} onUploaded={setMenuPicUrl} />
            </div>

            <button type="submit" disabled={saving} className="cta-liquid-btn w-full h-12 rounded-2xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save &amp; Apply Live</span>
            </button>
          </form>
        )}

        {activeTab === 'web_settings' && (
          <form onSubmit={handleSaveWebSettings} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4 max-w-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#0b8d70]" />
                <h2 className="text-base font-extrabold text-[#141d30]">Web Settings (Pairing Site)</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="glass-control h-8 px-3 rounded-full text-[11px] font-bold text-[#141d30] cursor-pointer"
              >
                Back to Bots
              </button>
            </div>
            {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            {saveMsg && <p className="text-xs font-bold text-[#0b8d70]">{saveMsg}</p>}

            {/* Custom Social / Website Button Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#3d506b]">
                  Custom Social Media / Website Button
                </label>
                <span className="text-[11px] font-semibold text-[#226bff]">
                  Selected: {socialPlatform.toUpperCase()}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl glass-subpanel">
                {[
                  { id: 'facebook', label: 'Facebook', icon: FaFacebook, color: 'text-[#1877f2]' },
                  { id: 'tiktok', label: 'TikTok', icon: FaTiktok, color: 'text-black dark:text-white' },
                  { id: 'instagram', label: 'Instagram', icon: FaInstagram, color: 'text-[#e1306c]' },
                  { id: 'youtube', label: 'YouTube', icon: FaYoutube, color: 'text-[#ff0000]' },
                  { id: 'website', label: 'Website', icon: FaGlobe, color: 'text-[#226bff]' },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = socialPlatform === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSocialPlatform(item.id)}
                      className={`h-9 px-3 flex-1 min-w-[92px] rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                        active
                          ? 'frosted-seg-active shadow-sm border border-white text-[#141d30]'
                          : 'hover:bg-white/40 text-[#5c708e]'
                      }`}
                      title={item.label}
                    >
                      <Icon className={`w-3.5 h-3.5 ${item.color} shrink-0`} />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <input
                  value={socialLink}
                  onChange={(e) => setSocialLink(e.target.value)}
                  placeholder={
                    socialPlatform === 'facebook' ? 'https://facebook.com/yourpage' :
                    socialPlatform === 'tiktok' ? 'https://tiktok.com/@yourusername' :
                    socialPlatform === 'instagram' ? 'https://instagram.com/yourusername' :
                    socialPlatform === 'youtube' ? 'https://youtube.com/@yourchannel' :
                    'https://yourwebsite.com'
                  }
                  className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-xs sm:text-sm font-semibold"
                />
              </div>

              <div>
                <input
                  value={socialLabel}
                  onChange={(e) => setSocialLabel(e.target.value)}
                  placeholder="Custom Button Title (Optional e.g. Follow on Instagram / Visit Website)"
                  className="frosted-input w-full h-9 px-3.5 rounded-xl text-xs font-semibold text-[#3d506b]"
                />
              </div>
            </div>

            {/* Background Wallpaper */}
            <div className="space-y-2 pt-2 border-t border-white/60">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#226bff]" />
                  <label className="block text-xs font-bold text-[#3d506b]">
                    Pairing Site Background Wallpaper
                  </label>
                </div>
                {wallpaperUrl && (
                  <button
                    type="button"
                    onClick={() => setWallpaperUrl('')}
                    className="text-[11px] text-rose-500 hover:text-rose-700 font-bold inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#5c708e]">
                Apni pairing site (/{creator.username}) ke background me custom wallpaper set karein.
              </p>
              <ImageKitUploader currentUrl={wallpaperUrl} onUploaded={setWallpaperUrl} />
              <input
                value={wallpaperUrl}
                onChange={(e) => setWallpaperUrl(e.target.value)}
                placeholder="Or paste direct image URL (https://...)"
                className="frosted-input w-full h-9 px-3.5 rounded-xl text-xs font-mono font-semibold text-[#3d506b]"
              />
              {wallpaperUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-white/80 shadow-inner h-24 bg-slate-900/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={wallpaperUrl} alt="Wallpaper Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                    <span className="text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded-full backdrop-blur-sm">
                      Pairing Page Background Preview
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button type="submit" disabled={saving} className="cta-liquid-btn w-full h-12 rounded-2xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Web Settings</span>
            </button>
          </form>
        )}
      </div>
    </PortalShell>
  );
}
