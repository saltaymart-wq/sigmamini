'use client';

import { useState } from 'react';
import { KeyRound, Copy, Check, Loader2, ShieldAlert, Radio } from 'lucide-react';

export function PairWidget({
  mode,
  username,
  botTitle = 'SIGMA MINI BOT',
  refCode = '',
  disabledReason = ''
}: {
  mode: 'tenant' | 'pool';
  username?: string;
  botTitle?: string;
  refCode?: string;
  disabledReason?: string;
}) {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [cleanCode, setCleanCode] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setCode('');
    setCopied(false);

    if (!phone.trim()) {
      setError('Apna WhatsApp number country code ke sath daalein (e.g. 923001234567).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/tenant/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          mode,
          username,
          refCode
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Pairing code generate nahi ho saka.');
      }
      setCode(json.pairingCode);
      setCleanCode(json.cleanCode || json.pairingCode.replace(/[^A-Za-z0-9]/g, ''));
      setWorkerId(json.workerId || 'mini-1');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Pairing error.');
    } finally {
      setLoading(false);
    }
  }

  async function copyCode() {
    if (!cleanCode) return;
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="rounded-3xl border border-sky-500/20 bg-slate-900/75 backdrop-blur-xl p-6 shadow-2xl">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{botTitle} Pairing</h2>
            <p className="text-xs text-slate-400">
              {mode === 'tenant'
                ? 'Branded multi-tenant bot pairing (auto load-balanced across 40 servers)'
                : 'Public Free Mini Bot Pool • Connected session auto-counts toward referral'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          <Radio className="w-3 h-3 animate-pulse" /> Ready
        </span>
      </div>

      {disabledReason ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>{disabledReason}</div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              WhatsApp Number (Country Code ke sath)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923438673242"
              className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-slate-700/80 focus:border-sky-400 outline-none font-mono text-white text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating Code...</span>
              </>
            ) : (
              <span>🔗 Get 8-Digit Pairing Code</span>
            )}
          </button>
        </form>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
          ❌ {error}
        </div>
      )}

      {code && (
        <div className="mt-5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-center">
          <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
            Pairing Code Ready ({workerId})
          </p>
          <div className="my-3 text-3xl sm:text-4xl font-black font-mono tracking-widest text-white">
            {code}
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied Clean Code!' : `Copy ${cleanCode}`}</span>
          </button>
          <p className="mt-3 text-xs text-slate-300">
            WhatsApp &gt; Linked Devices &gt; Link a Device &gt; Link with Phone Number mein yeh code daalein. Connect hote hi bot aur referral verify ho jayega!
          </p>
        </div>
      )}
    </div>
  );
}
