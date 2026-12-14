'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, LogIn, Loader2 } from 'lucide-react';
import { apiUrl } from '@/lib/clientHelpers';

interface MasterAdminGateProps {
  onAuthSuccess: (masterKey: string) => void;
  initialError?: string;
}

/**
 * Ultra-lightweight Zero-Knowledge Gatekeeper.
 *
 * This component is all the browser initially downloads on /mradmin.
 * Zero admin keys, zero admin tables, zero creator schemas, and zero platform
 * control actions exist in this initial chunk.
 */
export function MasterAdminGate({ onAuthSuccess, initialError }: MasterAdminGateProps) {
  const [keyInput, setKeyInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError || '');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanKey = keyInput.trim();
    if (!cleanKey) {
      setError('Please enter Master Admin Key.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(apiUrl('/api/admin/mradmin'), {
        headers: { 'x-master-key': cleanKey }
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid Master Admin Key or unauthorized access.');
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('sigma_mradmin_key', cleanKey);
      }

      onAuthSuccess(cleanKey);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto frosted-ios-card rounded-[28px] p-7 text-center space-y-4 shadow-xl">
      <div className="w-14 h-14 mx-auto rounded-2xl frosted-mint-card flex items-center justify-center">
        <Lock className="w-7 h-7 text-[#0b8d70]" />
      </div>
      <div>
        <h1 className="text-2xl font-black text-[#141d30]">Master Admin Console</h1>
        <p className="text-xs text-[#526582] mt-1">
          Zero-Knowledge Root Gate: Dashboard code is isolated and lazy-loaded only after verified authentication.
        </p>
      </div>

      {error && (
        <div className="frosted-blush-card rounded-2xl p-3 text-xs font-bold text-rose-600">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 pt-2 text-left">
        <div>
          <label className="block text-xs font-bold text-[#3d506b] mb-1">Master Admin Key</label>
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Enter Master Admin Key..."
            autoComplete="current-password"
            autoFocus
            className="frosted-input w-full h-11 px-3.5 rounded-2xl font-mono text-sm font-semibold"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="cta-liquid-btn w-full h-11 rounded-2xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-98 transition"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          <span>Verify &amp; Unlock Console</span>
        </button>
      </form>

      <div className="pt-2 border-t border-white/60 text-[11px] text-[#5c708e] flex items-center justify-between gap-2">
        <span>Protected by PBKDF2 + HMAC &amp; React Lazy</span>
        <Link href="/login" className="text-[#226bff] font-bold hover:underline">
          Superadmin Email Login &rarr;
        </Link>
      </div>
    </div>
  );
}
