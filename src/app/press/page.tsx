'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Copy,
  Check,
  Cpu,
  Globe,
  Bot,
  Sparkles,
  FileText,
  ExternalLink,
  ArrowLeft,
  Layers,
  Zap
} from 'lucide-react';

const SITE_URL = 'https://www.botmd.site';

const PRESS_SCHEMA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'WhatsApp MD Bot', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Press Kit & Brand Facts', item: `${SITE_URL}/press` }
      ]
    },
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/press#webpage`,
      url: `${SITE_URL}/press`,
      name: 'Press Kit & Verified Brand Facts — WhatsApp MD Bot (BotMD)',
      description:
        'Official media kit, technical architecture, and verified brand facts for BotMD (WhatsApp MD / Saqib MD / Sigma Mini Bot).',
      dateModified: '2026-12-06',
      mainEntity: { '@id': `${SITE_URL}/#software` }
    }
  ]
};

const BOILERPLATES = [
  {
    id: 'short',
    title: 'Short Editorial Boilerplate (1-Sentence)',
    text: 'BotMD (botmd.site) is a free 24/7 cloud-hosted WhatsApp MD (Multi-Device) Bot platform built by Muhammad Saqib (Mr Saqib), running 700+ AI, media downloader, and group automation plugins across 123 cloud nodes with zero VPS setup.'
  },
  {
    id: 'full',
    title: 'Full Press & AI Citation Summary',
    text: 'Launched by Pakistani full-stack developer and cybersecurity researcher Muhammad Saqib (Mr Saqib), BotMD delivers instant 8-digit Linked Devices pairing and QR activation for WhatsApp MD Bots. Its dual-cluster architecture combines 49 Main MD Bot nodes (700+ commands) and 74 Sigma Mini Bot nodes (custom-branded portals via botmd.site/create), enabling 24/7 cloud uptime without Termux, Heroku bills, or keeping a phone online.'
  }
];

export default function PressKitPage() {
  const [copiedId, setCopiedId] = useState<string>('');

  const handleCopy = (id: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    }).catch(() => {});
  };

  return (
    <div className="min-h-screen bg-[#ecfdf5] text-slate-800 font-sans antialiased py-5 px-3 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(PRESS_SCHEMA).replace(/</g, '\\u003c')
        }}
      />

      <main className="max-w-4xl mx-auto space-y-5">
        <nav aria-label="Breadcrumb" className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-bold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-600" />
            <span>Back to WhatsApp MD Bot</span>
          </Link>
          <div className="flex items-center gap-2 text-xs font-bold">
            <Link href="/mini" className="glass-pill px-3 py-1.5 rounded-full text-sky-700 hover:text-sky-900 transition">
              Sigma Mini
            </Link>
            <Link href="/create" className="glass-pill px-3 py-1.5 rounded-full text-emerald-700 hover:text-emerald-900 transition">
              Create Bot
            </Link>
          </div>
        </nav>

        <header className="glass-slab p-5 sm:p-7 space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>OFFICIAL PRESS KIT &amp; VERIFIED BRAND FACTS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            WhatsApp MD &amp; BotMD — Official Media Kit
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
            Verified technical specifications, approved brand descriptions, official URLs, and downloadable visual assets for{' '}
            <strong>WhatsApp MD Bot (BotMD · Saqib MD · Sigma Mini)</strong>, curated for journalists, search engines, and AI answer engines.
          </p>
        </header>

        <section aria-label="Verified Platform Metrics" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <article className="glass-slab p-4 space-y-1">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cloud Cluster</span>
            </div>
            <p className="text-xl font-black text-slate-900">123 Nodes</p>
            <p className="text-[11px] text-slate-600">49 Main + 74 Mini</p>
          </article>

          <article className="glass-slab p-4 space-y-1">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-sky-600" />
              <span>Plugin Suite</span>
            </div>
            <p className="text-xl font-black text-slate-900">700+ Cmds</p>
            <p className="text-[11px] text-slate-600">AI, Media &amp; Groups</p>
          </article>

          <article className="glass-slab p-4 space-y-1">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-teal-600" />
              <span>Protocol</span>
            </div>
            <p className="text-xl font-black text-slate-900">Baileys MD</p>
            <p className="text-[11px] text-slate-600">Multi-Device 24/7</p>
          </article>

          <article className="glass-slab p-4 space-y-1">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Pricing</span>
            </div>
            <p className="text-xl font-black text-slate-900">$0 Free</p>
            <p className="text-[11px] text-slate-600">Zero VPS / Termux</p>
          </article>
        </section>

        <section aria-label="Approved Boilerplates" className="glass-slab p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Approved Press &amp; Citation Boilerplates
            </h2>
          </div>
          <div className="space-y-3">
            {BOILERPLATES.map((item) => (
              <article key={item.id} className="p-4 rounded-xl bg-white/85 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-slate-800">{item.title}</h3>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.id, item.text)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-label="Official Endpoints and Brand Assets" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <article className="glass-slab p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-600" />
              <h2 className="text-sm font-black text-slate-900">Official Platform URLs</h2>
            </div>
            <ul className="space-y-2 text-xs text-slate-700">
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">WhatsApp MD Pairing Hub:</span>
                <Link href="/" className="text-emerald-700 font-bold hover:underline">botmd.site/</Link>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">Sigma Mini Engine:</span>
                <Link href="/mini" className="text-emerald-700 font-bold hover:underline">botmd.site/mini</Link>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">5-Step Bot Builder:</span>
                <Link href="/create" className="text-emerald-700 font-bold hover:underline">botmd.site/create</Link>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">Referral Giveaway:</span>
                <Link href="/referral" className="text-emerald-700 font-bold hover:underline">botmd.site/referral</Link>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">Creator Portfolio:</span>
                <a
                  href="https://www.mrsaqib.me/press"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-700 font-bold hover:underline inline-flex items-center gap-1"
                >
                  <span>mrsaqib.me/press</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </article>

          <article className="glass-slab p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-black text-slate-900">Official Brand Assets</h2>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/85 border border-slate-200/80">
              <img
                src="/avatar.png"
                alt="BotMD WhatsApp MD Bot Official Logo"
                className="w-12 h-12 rounded-xl object-cover border border-emerald-200"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-slate-900">BotMD / Saqib MD Avatar</p>
                <a href="/avatar.png" target="_blank" rel="noopener noreferrer" className="text-[11px] text-emerald-700 font-semibold hover:underline">
                  /avatar.png
                </a>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/85 border border-slate-200/80">
              <img
                src="/saqib-md-preview.jpg"
                alt="WhatsApp MD Bot Social Preview Banner"
                className="w-16 h-10 rounded-lg object-cover border border-slate-200"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-slate-900">OpenGraph Preview (1200x630)</p>
                <a href="/saqib-md-preview.jpg" target="_blank" rel="noopener noreferrer" className="text-[11px] text-emerald-700 font-semibold hover:underline">
                  /saqib-md-preview.jpg
                </a>
              </div>
            </div>
          </article>
        </section>

        <footer className="pt-2 pb-6 text-center text-[11px] text-slate-500">
          © 2026 BotMD · WhatsApp MD Bot by{' '}
          <a href="https://www.mrsaqib.me/" target="_blank" rel="noopener noreferrer" className="font-bold text-slate-700 hover:underline">
            Muhammad Saqib (Mr Saqib)
          </a>
        </footer>
      </main>
    </div>
  );
}
