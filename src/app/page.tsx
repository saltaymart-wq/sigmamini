'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { PairWidget } from '@/components/PairWidget';
import { Bot, Sparkles, Users, Layers, Shield, ArrowRight } from 'lucide-react';

const PORTAL_HOST = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://sigmamini.vercel.app')
  .replace(/^https?:\/\//i, '')
  .replace(/\/+$/, '');

export default function HomePage() {
  const [nodesCount, setNodesCount] = useState(28);
  const [totalCap, setTotalCap] = useState(1120);
  const [quotaSettings, setQuotaSettings] = useState({
    freeMaxBots: 1,
    proMaxBots: 8,
    proReferralsRequired: 15
  });
  const [poolWorkers, setPoolWorkers] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/workers/stats')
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
      <section className="text-center max-w-3xl mx-auto mb-12">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sky-500/10 border border-sky-500/25 text-xs font-bold text-sky-300 mb-5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>40-Server Multi-Tenant Engine • {nodesCount} Active Node(s) • {totalCap} Bot Capacity</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight mb-4">
          Apna Khud Ka Branded <span className="text-sky-400">WhatsApp Mini Bot</span> Banayein in 5 Steps
        </h1>

        <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-7">
          Apna Bot Name, Owner Number, ImageKit Menu Picture, aur Channel Link set karein — turant apni hosted pairing site (
          <code className="text-sky-300 font-mono">{PORTAL_HOST}/username</code>) aur admin panel (
          <code className="text-sky-300 font-mono">{PORTAL_HOST}/adminusername</code>) paayein!
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/create"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow-xl shadow-sky-500/25 transition"
          >
            <Bot className="w-4 h-4" />
            <span>Create Your Own Bot (Free Setup)</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl font-bold text-sm text-slate-200 bg-slate-900/80 border border-slate-700 hover:border-sky-500/40 transition"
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
          <article className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5">
            <Layers className="w-6 h-6 text-sky-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1">5-Step Instant Hosting</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Signup, Bot Name, Owner Number, ImageKit Menu Pic, aur Channel Link — publish karte hi custom URL live ho jata hai.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5">
            <Users className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1">{quotaSettings.freeMaxBots} Free -&gt; {quotaSettings.proMaxBots} PRO Bots</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Free accounts par {quotaSettings.freeMaxBots} bot slots milte hain. Apne <code className="text-emerald-300">?refq=username</code> se {quotaSettings.proReferralsRequired} verified connected referrals par <strong>{quotaSettings.proMaxBots} PRO Bots</strong> unlock honge.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5">
            <Shield className="w-6 h-6 text-purple-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1">Verified Anti-Cheat Tracking</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Referral sirf tab count hota hai jab naya number WhatsApp par connect (<code className="text-purple-300">open</code>) ho jaye — Main Bot aur Mini Bot dono par valid.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5">
            <Bot className="w-6 h-6 text-amber-400 mb-3" />
            <h3 className="font-bold text-white text-base mb-1">40 Bots / Heroku Server</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Shared pure-JS engine, bounded Signal stores, ImageKit CDN media aur smart auto-failover across 40 worker servers.
            </p>
          </article>
        </div>
      </section>
    </PortalShell>
  );
}
