'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { apiUrl, resolveBotUsernameFromLocation, sanitizeClientHttpUrl } from '@/lib/clientHelpers';
import { ExternalLink, Crown, Sparkles, UserCheck, Bot, Loader2 } from 'lucide-react';
import { FaFacebook, FaTiktok, FaInstagram, FaYoutube, FaGlobe, FaWhatsapp } from 'react-icons/fa6';

const UNLIMITED_MAX_PAIRS = 9999;

interface PublicCreatorPayload {
  username: string;
  bot_name: string;
  owner_name: string;
  menu_pic_url: string;
  channel_link: string;
  channel_name?: string;
  social_platform?: string;
  social_link?: string;
  social_label?: string;
  wallpaper_url?: string;
  plan: string;
  is_unlimited?: boolean;
  max_pairs: number;
  verified_referrals_count: number;
  activePairs: number;
}

interface LiveBotBadge {
  id: string;
  maskedPhone: string;
  status: string;
}

function resolveSocialBadge(link: string, rawPlatform?: string, customLabel?: string) {
  const p = String(rawPlatform || '').trim().toLowerCase();
  const url = String(link || '').trim().toLowerCase();

  if (p === 'facebook' || url.includes('facebook.com') || url.includes('fb.com')) {
    return {
      type: 'facebook',
      label: customLabel || 'Follow on Facebook',
      icon: FaFacebook,
      color: 'text-[#1877f2]',
      bg: 'frosted-ios-card border-[#1877f2]/30 hover:border-[#1877f2]/60'
    };
  }
  if (p === 'tiktok' || url.includes('tiktok.com')) {
    return {
      type: 'tiktok',
      label: customLabel || 'Follow on TikTok',
      icon: FaTiktok,
      color: 'text-[#000000] dark:text-white',
      bg: 'frosted-ios-card border-black/20 hover:border-black/40'
    };
  }
  if (p === 'instagram' || url.includes('instagram.com') || url.includes('instagr.am')) {
    return {
      type: 'instagram',
      label: customLabel || 'Follow on Instagram',
      icon: FaInstagram,
      color: 'text-[#e1306c]',
      bg: 'frosted-ios-card border-[#e1306c]/30 hover:border-[#e1306c]/60'
    };
  }
  if (p === 'youtube' || url.includes('youtube.com') || url.includes('youtu.be')) {
    return {
      type: 'youtube',
      label: customLabel || 'Watch on YouTube',
      icon: FaYoutube,
      color: 'text-[#ff0000]',
      bg: 'frosted-ios-card border-[#ff0000]/30 hover:border-[#ff0000]/60'
    };
  }
  if (p === 'whatsapp' || url.includes('whatsapp.com') || url.includes('wa.me')) {
    return {
      type: 'whatsapp',
      label: customLabel || 'Join WhatsApp',
      icon: FaWhatsapp,
      color: 'text-[#25d366]',
      bg: 'frosted-ios-card border-[#25d366]/30 hover:border-[#25d366]/60'
    };
  }
  return {
    type: 'website',
    label: customLabel || 'Visit Official Website',
    icon: FaGlobe,
    color: 'text-[#226bff]',
    bg: 'frosted-ios-card border-[#226bff]/30 hover:border-[#226bff]/60'
  };
}

export default function BotPage() {
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [creator, setCreator] = useState<PublicCreatorPayload | null>(null);
  const [liveBots, setLiveBots] = useState<LiveBotBadge[]>([]);
  const [quotaSettings, setQuotaSettings] = useState({
    freeMaxBots: 1,
    proMaxBots: 8,
    proReferralsRequired: 15
  });

  useEffect(() => {
    let active = true;
    const username = resolveBotUsernameFromLocation();
    if (!username || username.length < 3 || username.length > 24) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    fetch(apiUrl(`/api/creators/${encodeURIComponent(username)}`))
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json().catch(() => null);
      })
      .then((json) => {
        if (!active) return;
        if (!json?.success || !json?.creator) {
          setNotFoundState(true);
          document.title = 'Bot Not Found — SIGMA MINI';
          return;
        }
        const c = json.creator as PublicCreatorPayload;
        setCreator(c);
        setLiveBots(Array.isArray(json.liveBots) ? json.liveBots : []);
        if (json.quotaSettings) {
          setQuotaSettings({
            freeMaxBots: Number(json.quotaSettings.freeMaxBots ?? 1),
            proMaxBots: Number(json.quotaSettings.proMaxBots ?? 8),
            proReferralsRequired: Number(json.quotaSettings.proReferralsRequired ?? 15)
          });
        }
        document.title = `${c.bot_name || c.username} — Hosted by ${c.owner_name || c.username}`;
      })
      .catch(() => {
        if (active) setNotFoundState(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <PortalShell showCreateCta={false}>
        <div className="py-24 text-center">
          <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-[#5c708e]">Loading WhatsApp Bot Portal...</p>
        </div>
      </PortalShell>
    );
  }

  if (notFoundState || !creator) {
    return (
      <PortalShell>
        <div className="max-w-md mx-auto py-16 text-center frosted-ios-card rounded-[28px] p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl frosted-mint-card flex items-center justify-center mx-auto">
            <Bot className="w-7 h-7 text-[#0b8d70]" />
          </div>
          <h1 className="text-xl font-black text-[#141d30]">Bot Page Not Found</h1>
          <p className="text-xs text-[#5c708e] leading-relaxed">
            Yeh bot username mojood nahi hai ya suspend ho chuka hai. Aap apna khud ka branded WhatsApp Mini Bot abhi bana sakte hain!
          </p>
          <Link
            href="/create"
            className="cta-liquid-btn inline-flex items-center justify-center gap-2 px-6 h-11 rounded-2xl text-xs font-extrabold text-white"
          >
            Create Your Own Bot
          </Link>
        </div>
      </PortalShell>
    );
  }

  const botName = creator.bot_name || creator.username;
  const ownerName = creator.owner_name || creator.username;
  const isPro = creator.plan === 'pro';
  const isUnlimited = Boolean(creator.is_unlimited || creator.max_pairs >= UNLIMITED_MAX_PAIRS);
  const maxPairs = isUnlimited
    ? UNLIMITED_MAX_PAIRS
    : Math.max(0, Number(creator.max_pairs ?? quotaSettings.freeMaxBots));
  const slotsLeft = isUnlimited ? 999 : Math.max(0, maxPairs - creator.activePairs);
  const safeSocialLink = sanitizeClientHttpUrl(creator.social_link);
  const safeWallpaperUrl = sanitizeClientHttpUrl(creator.wallpaper_url);

  return (
    <PortalShell brandName={botName} showCreateCta={false}>
      {safeWallpaperUrl && (
        <div
          className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat pointer-events-none transition-all duration-700"
          style={{ backgroundImage: `url(${safeWallpaperUrl})` }}
        >
          <div className="absolute inset-0 bg-slate-950/25 backdrop-blur-[2px]" />
        </div>
      )}

      <div className="relative z-10 max-w-[500px] lg:max-w-4xl mx-auto grid lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <section className="lg:col-span-5 frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3.5">
            {creator.menu_pic_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={creator.menu_pic_url}
                alt={botName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] object-cover border-2 border-white shadow-md shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] sigma-brand-mark flex items-center justify-center text-xl font-black text-white shrink-0">
                {(botName || creator.username || 'BT').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full frosted-mint-card text-[#0b8d70] mb-1">
                {isPro ? <Crown className="w-3 h-3 text-amber-500" /> : <Sparkles className="w-3 h-3" />}
                <span>
                  {isUnlimited
                    ? `UNLIMITED · ${creator.activePairs}/∞ Bots`
                    : isPro
                    ? `PRO · ${creator.activePairs}/${maxPairs} Bots`
                    : `FREE · ${creator.activePairs}/${maxPairs} ${maxPairs === 1 ? 'Slot' : 'Slots'}`}
                </span>
              </div>
              <h1 className="text-xl font-black text-[#141d30] truncate">{botName}</h1>
              <p className="text-xs text-[#526582] flex items-center gap-1 truncate">
                <UserCheck className="w-3.5 h-3.5 text-[#0ec89c] shrink-0" />
                <span>by <strong className="text-[#141d30]">{ownerName}</strong></span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="glass-subpanel rounded-2xl p-3">
              <p className="text-lg font-black text-[#226bff] tabular-nums">{creator.activePairs} / {isUnlimited ? '∞' : maxPairs}</p>
              <p className="text-[11px] font-semibold text-[#5c708e]">Active Slots</p>
            </div>
            <div className="glass-subpanel rounded-2xl p-3">
              <p className={`text-lg font-black tabular-nums ${slotsLeft > 0 ? 'text-[#0b8d70]' : 'text-rose-500'}`}>
                {isUnlimited ? '∞' : slotsLeft}
              </p>
              <p className="text-[11px] font-semibold text-[#5c708e]">Available Slots</p>
            </div>
          </div>

          {/* Connected Bots Live Status */}
          <div className="glass-subpanel rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#141d30] flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${creator.activePairs > 0 ? 'bg-[#0ec89c] animate-pulse' : 'bg-slate-400'}`} />
                <span>Connected Bots ({creator.activePairs})</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full frosted-mint-card text-[#0b8d70]">
                {creator.activePairs > 0 ? 'Online' : 'Slots Ready'}
              </span>
            </div>

            {liveBots.length === 0 ? (
              <p className="text-[11.5px] text-[#5c708e]">Abhi koi bot connected nahi hai · Slots khali hain.</p>
            ) : (
              <div className="space-y-1.5">
                {liveBots.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl bg-white/40 border border-white/60"
                  >
                    <span className="font-mono font-bold text-[#141d30] tracking-wide">
                      {b.maskedPhone}
                    </span>
                    <span className="text-[10px] font-extrabold text-[#0b8d70] flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0ec89c]" />
                      Online
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Social / Website Button */}
          {safeSocialLink && (() => {
            const badge = resolveSocialBadge(safeSocialLink, creator.social_platform, creator.social_label);
            const Icon = badge.icon;
            return (
              <a
                href={safeSocialLink}
                target="_blank"
                rel="noopener noreferrer"
                className={`w-full h-11 rounded-2xl ${badge.bg} hover:brightness-98 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-98 text-[#141d30] shadow-sm`}
              >
                <Icon className={`w-4 h-4 ${badge.color} shrink-0`} />
                <span className="truncate">{badge.label}</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#5c708e] shrink-0" />
              </a>
            );
          })()}
        </section>

        <section className="lg:col-span-7 space-y-3.5">
          <PairWidget
            mode="tenant"
            username={creator.username}
            botTitle={botName}
            ownerName={ownerName}
            channelLink={creator.channel_link}
            slotsLeft={slotsLeft}
          />
        </section>
      </div>
    </PortalShell>
  );
}
