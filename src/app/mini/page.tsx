'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { Bot, Sparkles, Users, Layers, Shield, ArrowRight } from 'lucide-react';
import { apiUrl } from '@/lib/clientHelpers';

const PORTAL_HOST = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://www.botmd.site')
  .replace(/^https?:\/\//i, '')
  .replace(/\/+$/, '');

export default function HomePage() {
  const [portalHost, setPortalHost] = useState(PORTAL_HOST);
  const [nodesCount, setNodesCount] = useState(81);
  const [totalCap, setTotalCap] = useState(3240);
  const [quotaSettings, setQuotaSettings] = useState({
    freeMaxBots: 1,
    proMaxBots: 8,
    proReferralsRequired: 15
  });
  const [poolWorkers, setPoolWorkers] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.host) {
      setPortalHost(window.location.host);
    }
    let active = true;
    fetch(apiUrl('/api/workers/stats'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.success) return;
        if (typeof data.totalNodes === 'number' && data.totalNodes > 0) {
          setNodesCount(data.totalNodes);
        }
        if (typeof data.totalCapacity === 'number' && data.totalCapacity > 0) {
          setTotalCap(data.totalCapacity);
        }
        if (data.quotaSettings) {
          setQuotaSettings({
            freeMaxBots: Number(data.quotaSettings.freeMaxBots ?? 1),
            proMaxBots: Number(data.quotaSettings.proMaxBots ?? 8),
            proReferralsRequired: Number(data.quotaSettings.proReferralsRequired ?? 15)
          });
        }
        if (Array.isArray(data.poolWorkers)) {
          setPoolWorkers(data.poolWorkers.filter((u: unknown) => typeof u === 'string'));
        }
      })
      .catch(() => {
        // Keep clean defaults if offline
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PortalShell>
      <section className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-sky-200/90 text-xs font-extrabold text-[#0b63d6] shadow-xs mb-5">
          <Sparkles className="w-3.5 h-3.5 text-sky-600" />
          <span>Multi-Tenant Cloud Engine · {nodesCount} Active Node(s) · {totalCap} Bot Capacity</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[#0f172a] leading-tight mb-4">
          Apna Khud Ka Branded{' '}
          <span className="bg-gradient-to-r from-[#226bff] via-[#0ea5e9] to-[#0ec89c] bg-clip-text text-transparent">
            WhatsApp Mini Bot
          </span>{' '}
          Banayein in 5 Steps
        </h1>

        <p className="text-[#334155] font-medium text-sm sm:text-base leading-relaxed mb-7">
          Apna Bot Name, Owner Number, ImageKit Menu Picture, aur Channel Link set karein — turant apni hosted pairing site (
          <code className="px-1.5 py-0.5 rounded-md bg-white/85 border border-slate-200 text-[#0b63d6] font-mono font-bold text-[12px] sm:text-[13px]">
            {portalHost}/username
          </code>
          ) aur admin panel (
          <code className="px-1.5 py-0.5 rounded-md bg-white/85 border border-slate-200 text-[#0b63d6] font-mono font-bold text-[12px] sm:text-[13px]">
            {portalHost}/adminusername
          </code>
          ) paayein!
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/create"
            className="cta-liquid-btn inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm text-white shadow-lg shadow-sky-500/25 transition"
          >
            <Bot className="w-4 h-4" />
            <span>Create Your Own Bot (Free Setup)</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/login"
            className="frosted-ios-card inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm text-[#141d30] hover:border-sky-400/60 transition"
          >
            <span>Creator Admin Dashboard</span>
          </Link>
        </div>
      </section>

      <section className="grid lg:grid-cols-2 gap-6 items-start">
        <PairWidget
          mode="pool"
          botTitle="Public SIGMA MINI Pool"
          poolWorkers={poolWorkers}
        />

        <div className="grid sm:grid-cols-2 gap-4">
          <article className="frosted-ios-card rounded-[24px] p-5">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-3">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-extrabold text-[#141d30] text-base mb-1">5-Step Instant Hosting</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Signup, Bot Name, Owner Number, ImageKit Menu Pic, aur Channel Link — publish karte hi custom URL live ho jata hai.
            </p>
          </article>

          <article className="frosted-ios-card rounded-[24px] p-5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="font-extrabold text-[#141d30] text-base mb-1">{quotaSettings.freeMaxBots} Free -&gt; {quotaSettings.proMaxBots} PRO Bots</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Free accounts par {quotaSettings.freeMaxBots} bot slots milte hain. Apne{' '}
              <code className="px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">?refq=username</code>{' '}
              se {quotaSettings.proReferralsRequired} verified connected referrals par <strong>{quotaSettings.proMaxBots} PRO Bots</strong> unlock honge.
            </p>
          </article>

          <article className="frosted-ios-card rounded-[24px] p-5">
            <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center mb-3">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="font-extrabold text-[#141d30] text-base mb-1">Verified Anti-Cheat Tracking</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Referral sirf tab count hota hai jab naya number WhatsApp par connect (<code className="px-1 py-0.5 rounded bg-violet-50 text-violet-700 font-semibold">open</code>) ho jaye — Main Bot aur Mini Bot dono par valid.
            </p>
          </article>

          <article className="frosted-ios-card rounded-[24px] p-5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center mb-3">
              <Bot className="w-5 h-5" />
            </div>
            <h3 className="font-extrabold text-[#141d30] text-base mb-1">40 Bots / Heroku Server</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Shared pure-JS engine, bounded Signal stores, ImageKit CDN media aur smart auto-failover across {nodesCount} worker servers.
            </p>
          </article>
        </div>
      </section>
    </PortalShell>
  );
}
