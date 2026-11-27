import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { normalizeUsername } from '@/lib/security';
import { ExternalLink, ShieldCheck, Crown, Lock, UserCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

async function loadPublicCreator(rawSlug: string) {
  const username = normalizeUsername(rawSlug);
  if (!username) return null;
  const admin = getSupabaseAdmin();
  const { data: creator } = await admin
    .from('creators')
    .select('id, username, bot_name, owner_name, menu_pic_url, channel_link, channel_name, plan, max_pairs, verified_referrals_count, is_suspended')
    .eq('username', username)
    .maybeSingle();

  if (!creator || creator.is_suspended) return null;

  const { count } = await admin
    .from('bot_instances')
    .select('id', { count: 'exact', head: true })
    .eq('creator_id', creator.id)
    .in('status', ['pairing', 'connected']);

  return {
    ...creator,
    activePairs: count || 0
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
    description: `Pair your WhatsApp with ${creator.bot_name} (${creator.owner_name}) on SIGMA MINI 40-server cloud.`,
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

  const isPro = creator.plan === 'pro' && creator.max_pairs > 0;
  const slotsLeft = Math.max(0, (creator.max_pairs || 0) - creator.activePairs);
  const incomingRef = String(sp?.refq || sp?.ref || creator.username).trim().toLowerCase();

  return (
    <PortalShell brandName={creator.bot_name}>
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 rounded-3xl border border-sky-500/20 bg-slate-900/75 backdrop-blur-xl p-6 shadow-2xl space-y-5">
          <div className="flex items-center gap-4">
            {creator.menu_pic_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={creator.menu_pic_url}
                alt={creator.bot_name}
                className="w-20 h-20 rounded-2xl object-cover border-2 border-sky-400/50 shadow-lg"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center text-2xl font-black text-white">
                {creator.bot_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/25 mb-1">
                {isPro ? <Crown className="w-3 h-3 text-amber-400" /> : <Lock className="w-3 h-3" />}
                <span>{isPro ? `PRO CREATOR (${creator.activePairs}/${creator.max_pairs} Bots)` : `FREE TIER (${creator.verified_referrals_count}/15 Referrals)`}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white truncate">{creator.bot_name}</h1>
              <p className="text-xs text-slate-400 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                Owner: <strong className="text-slate-200">{creator.owner_name}</strong> (@{creator.username})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3">
              <p className="text-lg font-black text-sky-400">{creator.activePairs} / {creator.max_pairs}</p>
              <p className="text-[11px] text-slate-400">Hosted Bots</p>
            </div>
            <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3">
              <p className="text-lg font-black text-emerald-400">{creator.verified_referrals_count} / 15</p>
              <p className="text-[11px] text-slate-400">Connected Refs</p>
            </div>
          </div>

          {creator.channel_link && (
            <a
              href={creator.channel_link}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <span>📢 View Official Channel</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          <div className="rounded-2xl bg-slate-950/70 border border-slate-800/80 p-3.5 text-xs text-slate-400 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              Admin Owner?
            </span>
            <Link href={`/admin${creator.username}`} className="text-sky-400 font-bold hover:underline">
              Open /admin{creator.username} →
            </Link>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-5">
          {isPro ? (
            <PairWidget
              mode="tenant"
              username={creator.username}
              botTitle={creator.bot_name}
              refCode={incomingRef}
              disabledReason={
                slotsLeft <= 0
                  ? `${creator.bot_name} ke tamam ${creator.max_pairs}/${creator.max_pairs} PRO slots abhi connected hain.`
                  : ''
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-200">
                🔒 <strong>@{creator.username}</strong> abhi Free Tier (<strong>0 custom bots</strong>) par hai — <strong>{Math.max(0, 15 - creator.verified_referrals_count)}</strong> aur verified WhatsApp connections complete hote hi <strong>8 Custom Bots (PRO)</strong> unlock ho jayenge!
                Neeche Public Pool par connect kar ke creator ka referral +1 count karein 👇
              </div>
              <PairWidget
                mode="pool"
                username={creator.username}
                botTitle={`${creator.bot_name} • Referral Public Pool`}
                refCode={creator.username}
              />
            </div>
          )}
        </section>
      </div>
    </PortalShell>
  );
}
