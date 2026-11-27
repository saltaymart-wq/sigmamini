import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { getEffectiveCreatorQuota, reconcileCreatorBotInstances } from '@/lib/clusterScheduler';
import { normalizeUsername } from '@/lib/security';
import { ExternalLink, Crown, Sparkles, UserCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

async function loadPublicCreator(rawSlug: string) {
  if (!rawSlug || rawSlug.includes('.')) return null;
  const username = normalizeUsername(rawSlug);
  if (!username) return null;
  const admin = getSupabaseAdmin();
  const { data: creator } = await admin
    .from('creators')
    .select('id, username, bot_name, owner_name, menu_pic_url, channel_link, channel_name, plan, max_pairs, verified_referrals_count, is_suspended')
    .eq('username', username)
    .maybeSingle();

  if (!creator || creator.is_suspended) return null;

  const liveBots = await reconcileCreatorBotInstances(creator.id);
  const { isPro, maxPairs } = getEffectiveCreatorQuota(creator);

  return {
    ...creator,
    plan: isPro ? 'pro' : creator.plan,
    max_pairs: maxPairs,
    activePairs: liveBots.length
  };
}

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
  params,
  searchParams
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { username } = await params;
  const sp = await searchParams;
  const creator = await loadPublicCreator(username).catch(() => null);
  if (!creator) notFound();

  const isPro = creator.plan === 'pro';
  const maxPairs = creator.max_pairs > 0 ? creator.max_pairs : 1;
  const slotsLeft = Math.max(0, maxPairs - creator.activePairs);
  const incomingRef = String(sp?.refq || sp?.ref || creator.username).trim().toLowerCase();

  return (
    <PortalShell brandName={creator.bot_name}>
      <div className="max-w-[500px] lg:max-w-4xl mx-auto grid lg:grid-cols-12 gap-4 sm:gap-5 items-start">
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
                {creator.bot_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full frosted-mint-card text-[#0b8d70] mb-1">
                {isPro ? <Crown className="w-3 h-3 text-amber-500" /> : <Sparkles className="w-3 h-3" />}
                <span>
                  {isPro
                    ? `PRO · ${creator.activePairs}/${maxPairs} Bots`
                    : `FREE · ${creator.activePairs}/${maxPairs} Slot`}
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
              <p className="text-lg font-black text-[#226bff] tabular-nums">{creator.activePairs} / {maxPairs}</p>
              <p className="text-[11px] font-semibold text-[#5c708e]">Active Slots</p>
            </div>
            <div className="glass-subpanel rounded-2xl p-3">
              <p className="text-lg font-black text-[#0b8d70] tabular-nums">{creator.verified_referrals_count} / 15</p>
              <p className="text-[11px] font-semibold text-[#5c708e]">PRO Progress</p>
            </div>
          </div>

          {creator.channel_link && (
            <a
              href={creator.channel_link}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-2xl frosted-mint-card hover:brightness-98 text-[#0b8d70] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-98"
            >
              <span>View Official Channel</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </section>

        <section className="lg:col-span-7 space-y-3.5">
          {slotsLeft > 0 ? (
            <PairWidget
              mode="tenant"
              username={creator.username}
              botTitle={creator.bot_name}
              refCode={incomingRef}
            />
          ) : (
            <div className="space-y-3.5">
              <div className="frosted-blush-card rounded-2xl px-4 py-3 text-xs font-semibold text-[#6e3a42] space-y-2.5">
                <p>
                  {isPro
                    ? `${creator.bot_name} ke tamam ${maxPairs}/${maxPairs} PRO slots abhi connected hain.`
                    : `@${creator.username} ka 1/1 Free slot abhi active hai — 8 PRO bots unlock karne ke liye ${Math.max(0, 15 - creator.verified_referrals_count)} aur friends mrsaqib.me/bot par connect karein (ya neeche Default SIGMA MD se pair karein).`}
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
