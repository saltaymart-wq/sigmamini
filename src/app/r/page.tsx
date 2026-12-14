'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Gift, ArrowRight } from 'lucide-react';
import { apiUrl, resolveReferralSlugFromLocation } from '@/lib/clientHelpers';
import {
  getClientBrowserFingerprint,
  getOrCreateClientDeviceId
} from '@/lib/visitorFingerprint';

export default function ReferralRedirectPage() {
  const router = useRouter();
  const [slug, setSlug] = useState('');

  useEffect(() => {
    const raw = resolveReferralSlugFromLocation();
    setSlug(raw);

    if (!raw || raw.length < 3 || raw.length > 24) {
      router.replace('/referral');
      return;
    }

    try {
      document.cookie = `sigma_ref=${encodeURIComponent(raw)}; Path=/; Max-Age=604800; SameSite=Lax`;
      localStorage.setItem('sigma_active_ref', raw);
    } catch {
      // ignore storage errors
    }

    const deviceId = getOrCreateClientDeviceId();
    const browserFp = getClientBrowserFingerprint();

    fetch(apiUrl('/api/referral/open'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: raw,
        deviceId,
        browserFp,
        path: `/r/${raw}`
      })
    })
      .catch(() => {})
      .finally(() => {
        router.replace(`/?ref=${encodeURIComponent(raw)}`);
      });
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-slab max-w-md w-full p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          <Gift className="w-6 h-6 text-emerald-600" />
        </div>
        <h1 className="text-lg font-black text-slate-900">
          {slug ? `Opening @${slug}'s Referral Link...` : 'Redirecting to Referral Hub...'}
        </h1>
        <p className="text-xs text-slate-600">
          Aapko free 24/7 WhatsApp Bot pairing page par bheja ja raha hai.
        </p>
        <Link
          href={slug ? `/?ref=${encodeURIComponent(slug)}` : '/referral'}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
        >
          <span>Continue Now</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
