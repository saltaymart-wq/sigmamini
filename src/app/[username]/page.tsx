import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { getEffectiveCreatorQuota, getPlatformQuotaConfig, reconcileCreatorBotInstances, UNLIMITED_MAX_PAIRS } from '@/lib/clusterScheduler';
import { normalizeUsername, RESERVED_SLUGS, sanitizeExternalHttpUrl } from '@/lib/security';
import { ExternalLink, Crown, Sparkles, UserCheck } from 'lucide-react';
import { FaFacebook, FaTiktok, FaInstagram, FaYoutube, FaGlobe, FaWhatsapp } from 'react-icons/fa6';

// Pure Edge CDN ISR Caching (zero SSR/Fluid compute per visitor): Revalidate every 60s
export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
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
      bg: 'frosted-ios-card border-[#1877f2]/30 hover:border-[#1877f2]/60',
    };
  }
  if (p === 'tiktok' || url.includes('tiktok.com')) {
    return {
      type: 'tiktok',
      label: customLabel || 'Follow on TikTok',
      icon: FaTiktok,
      color: 'text-[#000000] dark:text-white',
      bg: 'frosted-ios-card border-black/20 hover:border-black/40',
    };
  }
  if (p === 'instagram' || url.includes('instagram.com') || url.includes('instagr.am')) {
    return {
      type: 'instagram',
      label: customLabel || 'Follow on Instagram',
      icon: FaInstagram,
      color: 'text-[#e1306c]',
      bg: 'frosted-ios-card border-[#e1306c]/30 hover:border-[#e1306c]/60',
    };
  }
  if (p === 'youtube' || url.includes('youtube.com') || url.includes('youtu.be')) {
    return {
      type: 'youtube',
      label: customLabel || 'Watch on YouTube',
      icon: FaYoutube,
      color: 'text-[#ff0000]',
      bg: 'frosted-ios-card border-[#ff0000]/30 hover:border-[#ff0000]/60',
    };
  }
  return {
    type: 'website',
    label: customLabel || 'Visit Official Website',
    icon: FaGlobe,
    color: 'text-[#226bff]',
    bg: 'frosted-ios-card border-[#226bff]/30 hover:border-[#226bff]/60',
  };
}

const loadPublicCreator = cache(async function loadPublicCreator(rawSlug: string) {
  if (!rawSlug || rawSlug.includes('.')) return null;
  const username = normalizeUsername(rawSlug);
  if (!username || RESERVED_SLUGS.has(username)) return null;
  const admin = getSupabaseAdmin();

  let { data: creator, error: creatorErr } = await admin
    .from('creators')
    .select('id, username, bot_name, owner_name, menu_pic_url, channel_link, channel_name, plan, max_pairs, is_unlimited, verified_referrals_count, is_suspended, social_platform, social_link, social_label, wallpaper_url')
    .eq('username', username)
    .maybeSingle();

  if (creatorErr && /column.*does not exist/i.test(creatorErr.message)) {
    const fallbackRes = await admin
      .from('creators')
      .select('id, username, bot_name, owner_name, menu_pic_url, channel_link, channel_name, plan, max_pairs, verified_referrals_count, is_suspended')
      .eq('username', username)
      .maybeSingle();
    creator = fallbackRes.data ? {
      ...fallbackRes.data,
      is_unlimited: false,
      social_platform: 'website',
      social_link: '',
      social_label: '',
      wallpaper_url: ''
    } : null;
  }

  if (!creator || creator.is_suspended) return null;

  const [liveBots, quotaSettings] = await Promise.all([
    reconcileCreatorBotInstances(creator.id, { noStore: false }),
    getPlatformQuotaConfig()
  ]);
  const { isPro, isUnlimited, maxPairs } = getEffectiveCreatorQuota(creator, quotaSettings);

  return {
    ...creator,
    bot_name: creator.bot_name || creator.username,
    owner_name: creator.owner_name || creator.username,
    plan: isPro ? 'pro' : creator.plan,
    is_unlimited: isUnlimited,
    max_pairs: maxPairs,
    activePairs: liveBots.length,
    quotaSettings
  };
});

export async function generateMetadata({
  params
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const creator = await loadPublicCreator(username).catch(() => null);
  if (!creator) return { title: 'Bot Not Found — SIGMA MINI' };
  return {
    title: `${creator.bot_name} — Hosted by ${creator.owner_name}`,
    description: `Pair your WhatsApp with ${creator.bot_name} (${creator.owner_name}) on SIGMA MINI cloud.`,
    openGraph: {
      title: creator.bot_name,
      description: `Hosted WhatsApp Bot by @${creator.username}`,
      images: creator.menu_pic_url ? [{ url: creator.menu_pic_url }] : undefined
    }
  };
}

export default async function CreatorPairPage({
  params
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const creator = await loadPublicCreator(username).catch(() => null);
  if (!creator) notFound();

  const isPro = creator.plan === 'pro';
  const isUnlimited = Boolean(creator.is_unlimited || creator.max_pairs >= UNLIMITED_MAX_PAIRS);
  const maxPairs = isUnlimited ? UNLIMITED_MAX_PAIRS : Math.max(0, Number(creator.max_pairs ?? creator.quotaSettings.freeMaxBots));
  const slotsLeft = isUnlimited ? 999 : Math.max(0, maxPairs - creator.activePairs);
  const proReqRefs = creator.quotaSettings.proReferralsRequired;
  const proMaxBots = creator.quotaSettings.proMaxBots;
  const safeSocialLink = sanitizeExternalHttpUrl(creator.social_link);
  const safeChannelLink = sanitizeExternalHttpUrl(creator.channel_link);
  const safeWallpaperUrl = sanitizeExternalHttpUrl(creator.wallpaper_url);

  return (
    <PortalShell brandName={creator.bot_name} showCreateCta={false}>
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
                alt={creator.bot_name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] object-cover border-2 border-white shadow-md shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] sigma-brand-mark flex items-center justify-center text-xl font-black text-white shrink-0">
                {(creator.bot_name || creator.username || 'BT').slice(0, 2).toUpperCase()}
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
              <h1 className="text-xl font-black text-[#141d30] truncate">{creator.bot_name}</h1>
              <p className="text-xs text-[#526582] flex items-center gap-1 truncate">
                <UserCheck className="w-3.5 h-3.5 text-[#0ec89c] shrink-0" />
                <span>by <strong className="text-[#141d30]">{creator.owner_name}</strong></span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="glass-subpanel rounded-2xl p-3">
              <p className="text-lg font-black text-[#226bff] tabular-nums">{creator.activePairs} / {isUnlimited ? '∞' : maxPairs}</p>
              <p className="text-[11px] font-semibold text-[#5c708e]">Active Slots</p>
            </div>
            <div className="glass-subpanel rounded-2xl p-3">
              <p className="text-lg font-black text-[#0b8d70] tabular-nums">
                {isUnlimited ? '∞' : `${creator.verified_referrals_count} / ${proReqRefs}`}
              </p>
              <p className="text-[11px] font-semibold text-[#5c708e]">PRO Progress</p>
            </div>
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

          {/* Dedicated Official WhatsApp Channel Button */}
          {safeChannelLink && (
            <a
              href={safeChannelLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-2xl frosted-mint-card text-[#0b8d70] hover:brightness-98 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-98 shadow-sm"
            >
              <FaWhatsapp className="w-4 h-4 text-[#25d366] shrink-0" />
              <span className="truncate">View Official Channel</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#0b8d70] shrink-0" />
            </a>
          )}
        </section>

        <section className="lg:col-span-7 space-y-3.5">
          {slotsLeft > 0 ? (
            <PairWidget
              mode="tenant"
              username={creator.username}
              botTitle={creator.bot_name}
            />
          ) : (
            <div className="space-y-3.5">
              <div className="frosted-blush-card rounded-2xl px-4 py-3 text-xs font-semibold text-[#6e3a42] space-y-2.5">
                <p>
                  {isPro
                    ? `${creator.bot_name} ke tamam ${maxPairs}/${maxPairs} PRO slots abhi connected hain.`
                    : `@${creator.username} ka ${maxPairs}/${maxPairs} Free quota abhi active hai — ${proMaxBots} PRO bots unlock karne ke liye ${Math.max(0, proReqRefs - creator.verified_referrals_count)} aur friends mrsaqib.me/bot par connect karein (ya neeche Default SIGMA MD se pair karein).`}
                </p>
                {!isPro && (
                  <a
                    href={`https://mrsaqib.me/bot?ref=${creator.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full cta-liquid-btn text-white text-xs font-extrabold"
                  >
                    <span>Refer via mrsaqib.me/bot</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              {!isPro && (
                <PairWidget
                  mode="pool"
                  username={creator.username}
                  botTitle={`${creator.bot_name} · Referral Pool`}
                  refCode={creator.username}
                />
              )}
            </div>
          )}
        </section>
      </div>
    </PortalShell>
  );
}
