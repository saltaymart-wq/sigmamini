'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Bot } from 'lucide-react';

export default function ReferralRemovedRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-slab max-w-md w-full p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          <Bot className="w-6 h-6 text-emerald-600" />
        </div>
        <h1 className="text-lg font-black text-slate-900">Redirecting to BotMD...</h1>
        <p className="text-xs text-slate-600">
          Free 24/7 WhatsApp MD Bot pairing page par bheja ja raha hai.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
        >
          <span>Open BotMD</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
