'use client';

import { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { ImageKitUploader } from '@/components/ImageKitUploader';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { Copy, Check, Crown, Sparkles, Trash2, Loader2, Save, RefreshCw, ExternalLink, Lock } from 'lucide-react';
import { FaFacebook, FaTiktok, FaInstagram, FaYoutube, FaGlobe, FaWhatsapp } from 'react-icons/fa6';

function detectPlatformFromUrl(rawUrl: string, nameHint = '') {
  const url = String(rawUrl || '').toLowerCase();
  const hint = String(nameHint || '').toLowerCase();
  if (hint === 'facebook' || url.includes('facebook.com') || url.includes('fb.com') || url.includes('fb.watch')) return 'facebook';
  if (hint === 'tiktok' || url.includes('tiktok.com')) return 'tiktok';
  if (hint === 'instagram' || url.includes('instagram.com') || url.includes('instagr.am')) return 'instagram';
  if (hint === 'youtube' || url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
  if (hint === 'whatsapp' || url.includes('whatsapp.com/channel') || /@newsletter/i.test(url)) return 'whatsapp';
  return 'website';
}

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
  const [platform, setPlatform] = useState('website');
  const [customLabel, setCustomLabel] = useState('');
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
        setError(json.error || 'Apne sahi owner account se login karein.');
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
      const rawPlatform = String(c.channel_name || '').toLowerCase().trim();
      const detected = detectPlatformFromUrl(c.channel_link || '', rawPlatform);
      setPlatform(detected);
      if (c.channel_name && !['website', 'facebook', 'tiktok', 'instagram', 'youtube', 'whatsapp'].includes(rawPlatform)) {
        setCustomLabel(c.channel_name);
      } else {
        setCustomLabel('');
      }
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
          channelName: customLabel.trim() || platform,
          ...(resolvedJid ? { channelJid: resolvedJid } : {})
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Save failed.');
      setSaveMsg('Settings saved & synced live!');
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
  const pct = Math.min(100, Math.round((creator.verified_referrals_count / 15) * 100));
  const isPro = creator.plan === 'pro';

  return (
    <PortalShell brandName={`${creator.bot_name} Studio`}>
      <div className="space-y-4 sm:space-y-5">
        <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full frosted-mint-card text-[#0b8d70] mb-1.5">
              {isPro ? <Crown className="w-3.5 h-3.5 text-amber-500" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {isPro
                  ? `PRO · ${creator.activePairs}/${creator.max_pairs} Bots`
                  : `FREE · ${creator.activePairs}/${creator.max_pairs || 1} Slot`}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#141d30]">@{creator.username} Studio</h1>
          </div>
          <div className="flex items-center gap-2">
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

        <section className="frosted-mint-card rounded-[28px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#141d30]">
                Referral Progress ({creator.verified_referrals_count} / 15)
              </h2>
              <p className="text-xs text-[#455a76]">
                Apna referral link (mrsaqib.me/bot) share karein — 15 verified bot connections par 8 PRO bots unlock ho jate hain.
              </p>
            </div>
            <span className="text-base font-black text-[#0b8d70]">{pct}%</span>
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

        <div className="grid lg:grid-cols-2 gap-4 sm:gap-5 items-start">
          <form onSubmit={handleSaveBranding} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-3.5">
            <h2 className="text-base font-extrabold text-[#141d30]">Bot Branding</h2>
            {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            {saveMsg && <p className="text-xs font-bold text-[#0b8d70]">{saveMsg}</p>}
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
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#3d506b]">
                  Social Media / Website Button
                </label>
                <span className="text-[11px] font-semibold text-[#0b8d70]">
                  Active: {platform.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 rounded-2xl glass-subpanel">
                {[
                  { id: 'facebook', label: 'Facebook', icon: FaFacebook, color: 'text-[#1877f2]' },
                  { id: 'tiktok', label: 'TikTok', icon: FaTiktok, color: 'text-black dark:text-white' },
                  { id: 'instagram', label: 'Instagram', icon: FaInstagram, color: 'text-[#e1306c]' },
                  { id: 'youtube', label: 'YouTube', icon: FaYoutube, color: 'text-[#ff0000]' },
                  { id: 'website', label: 'Website', icon: FaGlobe, color: 'text-[#226bff]' },
                  { id: 'whatsapp', label: 'Channel', icon: FaWhatsapp, color: 'text-[#25d366]' },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = platform === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPlatform(item.id)}
                      className={`h-9 px-1.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition active:scale-95 cursor-pointer ${
                        active
                          ? 'frosted-seg-active shadow-sm border border-white'
                          : 'hover:bg-white/40 text-[#5c708e]'
                      }`}
                      title={item.label}
                    >
                      <Icon className={`w-3.5 h-3.5 ${item.color} shrink-0`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <input
                  value={channelLink}
                  onChange={(e) => {
                    const val = e.target.value;
                    setChannelLink(val);
                    const auto = detectPlatformFromUrl(val);
                    if (val.trim()) setPlatform(auto);
                  }}
                  placeholder={
                    platform === 'facebook' ? 'https://facebook.com/yourpage' :
                    platform === 'tiktok' ? 'https://tiktok.com/@yourusername' :
                    platform === 'instagram' ? 'https://instagram.com/yourusername' :
                    platform === 'youtube' ? 'https://youtube.com/@yourchannel' :
                    platform === 'whatsapp' ? 'https://whatsapp.com/channel/0029Va...' :
                    'https://yourwebsite.com'
                  }
                  className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-xs sm:text-sm font-semibold"
                />
              </div>

              <div>
                <input
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Custom Button Title (Optional e.g. Follow Me / Visit Store)"
                  className="frosted-input w-full h-9 px-3.5 rounded-xl text-xs font-semibold text-[#3d506b]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#3d506b] mb-1">Menu Picture</label>
              <ImageKitUploader currentUrl={menuPicUrl} onUploaded={setMenuPicUrl} />
            </div>
            <button type="submit" disabled={saving} className="cta-liquid-btn w-full h-12 rounded-2xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Changes</span>
            </button>
          </form>

          <div className="space-y-4 sm:space-y-5">
            <section className="frosted-ios-card rounded-[28px] p-5 sm:p-6">
              <h2 className="text-base font-extrabold text-[#141d30] mb-3">
                Hosted Bots ({creator.activePairs} / {creator.max_pairs || 1})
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
        </div>
      </div>
    </PortalShell>
  );
}
