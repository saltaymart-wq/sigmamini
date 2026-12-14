'use client';

import { useState, useEffect } from 'react';
import { KeyRound, Copy, Check, Loader2, ShieldAlert, RefreshCw, ExternalLink } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa6';
import { apiUrl } from '@/lib/clientHelpers';

const COUNTRY_CHIPS = [
  { code: '92', label: 'PK +92' },
  { code: '91', label: 'IN +91' },
  { code: '971', label: 'AE +971' },
  { code: '44', label: 'UK +44' }
];

export function PairWidget({
  mode,
  username,
  botTitle = 'SIGMA MINI BOT',
  ownerName = '',
  channelLink = '',
  slotsLeft,
  refCode = '',
  disabledReason = '',
  poolWorkers = []
}: {
  mode: 'tenant' | 'pool';
  username?: string;
  botTitle?: string;
  ownerName?: string;
  channelLink?: string;
  slotsLeft?: number;
  refCode?: string;
  disabledReason?: string;
  poolWorkers?: string[];
}) {
  const [phone, setPhone] = useState('');
  const [resolvedRef, setResolvedRef] = useState(refCode);
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [cleanCode, setCleanCode] = useState('');
  const [error, setError] = useState('');
  const [slotsFullCard, setSlotsFullCard] = useState<{
    isFull: boolean;
    message: string;
    channelLink?: string;
  } | null>(null);
  const [canForceRetry, setCanForceRetry] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Only fetch creator slots client-side if SSR didn't already provide slotsLeft
    if (!username || slotsLeft !== undefined) return;
    fetch(apiUrl(`/api/creators/${encodeURIComponent(username)}`))
      .then((r) => r.json())
      .then((data) => {
        if (data?.creator?.activePairs !== undefined) {
          const remoteSlotsLeft = data.creator.is_unlimited ? 999 : Math.max(0, data.creator.max_pairs - data.creator.activePairs);
          if (remoteSlotsLeft > 0) {
            setSlotsFullCard(null);
          }
        }
      })
      .catch(() => {});
  }, [username, slotsLeft]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    const rawMatch = window.location.search.match(/[?&]refq?\??=([a-zA-Z0-9_-]{3,24})/i);
    const fromUrl = (q.get('refq') || q.get('ref') || rawMatch?.[1] || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (fromUrl && fromUrl.length >= 3 && fromUrl.length <= 24) {
      document.cookie = `sigma_ref=${encodeURIComponent(fromUrl)}; max-age=${60 * 60 * 24 * 7}; path=/; samesite=lax`;
    }
    const m = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/);
    const fromCookie = m?.[1] ? decodeURIComponent(m[1]).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') : '';
    const candidate = fromUrl || refCode || fromCookie;
    if (candidate && candidate.length >= 3 && candidate.length <= 24) {
      setResolvedRef(candidate);
    }
  }, [refCode]);

  function applyPrefix(cc: string) {
    const cleaned = phone.replace(/[^0-9]/g, '');
    const existing = COUNTRY_CHIPS.find((c) => cleaned.startsWith(c.code));
    const localPart = existing ? cleaned.slice(existing.code.length) : cleaned.replace(/^0+/, '');
    setPhone(`${cc}${localPart}`);
  }

  async function requestPair(force = false) {
    setError('');
    setSlotsFullCard(null);
    setCanForceRetry(false);
    setCode('');
    setCopied(false);

    const clean = phone.replace(/[^0-9]/g, '');
    if (!clean || clean.length < 10) {
      setError('Apna WhatsApp number country code ke sath daalein (e.g. 923001234567).');
      return;
    }

    setLoading(true);

    if (mode === 'tenant' && slotsLeft !== undefined && slotsLeft <= 0 && !force) {
      await new Promise((r) => setTimeout(r, 450));
      setSlotsFullCard({
        isFull: true,
        message: `${botTitle} ke tamam bot slots filhal occupied hain. Naye slots khali hone par dobara check karein ya bot owner (${ownerName || username || 'admin'}) se rabta karein.`,
        channelLink
      });
      setLoading(false);
      return;
    }

    try {
      // Client-side direct-to-Heroku pairing for Public Pool (bypasses Vercel Fluid Compute!)
      if (mode === 'pool') {
        let candidateWorkers = Array.isArray(poolWorkers) ? poolWorkers : [];
        if (candidateWorkers.length === 0) {
          const statsRes = await fetch(apiUrl('/api/workers/stats')).catch(() => null);
          const statsJson = await statsRes?.json().catch(() => null);
          if (Array.isArray(statsJson?.poolWorkers)) {
            candidateWorkers = statsJson.poolWorkers;
          }
        }
        const refParam = resolvedRef || refCode;
        for (const baseUrl of candidateWorkers.slice(0, 3)) {
          try {
            const directUrl = `${baseUrl.replace(/\/+$/, '')}/pair?number=${encodeURIComponent(clean)}&pool=1${force ? '&force=true' : ''}${refParam ? `&refq=${encodeURIComponent(refParam)}` : ''}`;
            const dRes = await fetch(directUrl, { signal: AbortSignal.timeout(20000) });
            const dJson = await dRes.json().catch(() => null);
            if (dRes.status === 409) {
              setCanForceRetry(true);
              throw new Error(dJson?.error || `Bot already connected (+${clean}).`);
            }
            if (dRes.ok && dJson?.success && dJson?.pairingCode) {
              const rawCode = String(dJson.pairingCode).replace(/[^A-Za-z0-9]/g, '');
              setCode(rawCode.match(/.{1,4}/g)?.join('-') || String(dJson.pairingCode));
              setCleanCode(rawCode);
              return;
            }
          } catch (directErr: unknown) {
            if (directErr instanceof Error && /already connected/i.test(directErr.message)) {
              throw directErr;
            }
          }
        }
      }

      const res = await fetch(apiUrl('/api/tenant/pair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          mode,
          username,
          refCode: resolvedRef || refCode,
          force
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.slotsFull || json.code === 'QUOTA_EXCEEDED' || json.code === 'PRO_REQUIRED') {
          setSlotsFullCard({
            isFull: true,
            message: json.error || `${botTitle} ke tamam bot slots filhal occupied hain. Naye slots khali hone par dobara check karein ya bot owner (${ownerName || username || 'admin'}) se rabta karein.`,
            channelLink: json.channelLink || channelLink
          });
          return;
        }
        if (json.alreadyConnected || res.status === 409) {
          setCanForceRetry(true);
        }
        throw new Error(json.error || 'Pairing code generate nahi ho saka.');
      }
      setCode(json.pairingCode);
      setCleanCode(json.cleanCode || json.pairingCode.replace(/[^A-Za-z0-9]/g, ''));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Pairing error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await requestPair(false);
  }

  async function copyCode() {
    if (!cleanCode) return;
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-2xl frosted-mint-card flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-[#0b8d70]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold text-[#141d30] truncate">{botTitle}</h2>
            <p className="text-xs text-[#526582]">
              {mode === 'tenant'
                ? 'Link WhatsApp with 8-digit pairing code'
                : 'Public Pool · Connected session counts +1 referral'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full frosted-mint-card text-[#0b8d70] shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#0ec89c] animate-pulse" />
          Live
        </span>
      </div>

      {disabledReason ? (
        <div className="frosted-blush-card rounded-2xl p-4 text-xs sm:text-sm text-[#7a313a] flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div>{disabledReason}</div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="flex flex-wrap gap-1.5">
            {COUNTRY_CHIPS.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => applyPrefix(c.code)}
                className="px-3 py-1.5 rounded-full glass-control text-[11.5px] font-bold text-[#18243d] hover:bg-white/80 active:scale-95 transition cursor-pointer"
              >
                {c.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-[#3d506b] mb-1.5">
              WhatsApp Number (Country Code ke sath)
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923001234567"
              className="frosted-input w-full h-12 px-4 rounded-2xl font-mono text-[15px] font-semibold placeholder:text-[#8ea0b8]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="cta-liquid-btn w-full h-12 rounded-2xl font-extrabold text-sm text-white disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating Code...</span>
              </>
            ) : (
              <span>Get 8-Digit Pairing Code</span>
            )}
          </button>
        </form>
      )}

      {slotsFullCard && (
        <div className="mt-4 frosted-blush-card rounded-[24px] p-5 sm:p-6 text-center space-y-3.5 border border-rose-300/30 shadow-sm animate-in fade-in zoom-in-95 duration-200">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center mx-auto text-xl font-black">
            ⚠️
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-black text-[#141d30]">
              Tamam Slots Abhi Full Hain
            </h3>
            <p className="text-xs text-[#526582] leading-relaxed max-w-sm mx-auto">
              {slotsFullCard.message}
            </p>
          </div>
        </div>
      )}

      {error && !slotsFullCard && (
        <div className="mt-4 frosted-blush-card rounded-2xl p-3.5 text-xs font-semibold text-[#9a2b37] space-y-2.5">
          <div>{error}</div>
          {canForceRetry && (
            <button
              type="button"
              disabled={loading}
              onClick={() => requestPair(true)}
              className="w-full h-11 rounded-xl frosted-seg-active font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Purana Session Replace Kar Ke Dobara Pair Karein</span>
            </button>
          )}
        </div>
      )}

      {code && (
        <div className="mt-4 frosted-mint-card rounded-[24px] p-5 text-center space-y-3">
          <p className="text-[11px] font-extrabold text-[#0b8d70] uppercase tracking-widest">
            Your 8-Digit Pairing Code
          </p>
          <div className="text-3xl sm:text-4xl font-black font-mono tracking-[0.18em] text-[#141d30]">
            {code}
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full frosted-seg-active font-bold text-xs cursor-pointer active:scale-95 transition"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Code Copied!' : `Copy ${cleanCode}`}</span>
          </button>
          <p className="text-[11.5px] text-[#455a76] leading-relaxed">
            WhatsApp → Linked Devices → Link a Device → Link with Phone Number mein yeh code daalein.
          </p>
        </div>
      )}
    </div>
  );
}
