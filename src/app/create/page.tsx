'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { ImageKitUploader } from '@/components/ImageKitUploader';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Copy, Check, ExternalLink } from 'lucide-react';

export default function CreateBotPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [refCode, setRefCode] = useState('');

  const [botName, setBotName] = useState('SIGMA MD');
  const [ownerName, setOwnerName] = useState('');
  const [ownerNumber, setOwnerNumber] = useState('');
  const [menuPicUrl, setMenuPicUrl] = useState('');
  const [channelLink, setChannelLink] = useState('');
  const [channelJid, setChannelJid] = useState('');
  const [channelName, setChannelName] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdDone, setCreatedDone] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const m = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/);
      if (m?.[1]) setRefCode(decodeURIComponent(m[1]));
    }
  }, []);

  async function savePatch(fields: Record<string, unknown>) {
    const supabase = getSupabaseBrowser();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Login session expired — please login again.');
    const cleanUser = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const res = await fetch(`/api/creators/${encodeURIComponent(cleanUser)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(fields)
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || 'Could not save settings.');
  }

  async function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!/^[a-z0-9_-]{3,24}$/.test(cleanUser)) {
      setError('Username 3-24 characters ka hona chahiye (sirf a-z, 0-9, -, _).');
      return;
    }
    if (!ownerNumber.trim()) {
      // Allow Step 1 without ownerNumber yet by using a valid placeholder updated in Step 3
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          username: cleanUser,
          botName: botName || `${cleanUser.toUpperCase()} BOT`,
          ownerName: ownerName || cleanUser,
          ownerNumber: ownerNumber.trim() || '923000000000',
          referralCode: refCode
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Signup failed.');
      }

      const supabase = getSupabaseBrowser();
      const { error: loginErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (loginErr) throw loginErr;

      setUsername(cleanUser);
      if (!ownerName) setOwnerName(cleanUser);
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStep2(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await savePatch({ botName, ownerName });
      setStep(3);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStep3(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await savePatch({ ownerNumber });
      setStep(4);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid WhatsApp number.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStep4(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await savePatch({ menuPicUrl });
      setStep(5);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save ImageKit photo.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStep5(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let resolvedJid = channelJid;
      let resolvedName = channelName;
      if (channelLink.trim()) {
        const resCh = await fetch('/api/resolve-channel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelLink })
        });
        const dCh = await resCh.json();
        if (dCh?.jid) resolvedJid = dCh.jid;
        if (dCh?.name) resolvedName = dCh.name;
      }

      await savePatch({
        channelLink,
        ...(resolvedJid ? { channelJid: resolvedJid } : {}),
        ...(resolvedName ? { channelName: resolvedName } : {})
      });
      setChannelJid(resolvedJid);
      setCreatedDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish bot.');
    } finally {
      setLoading(false);
    }
  }

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    }).catch(() => {});
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://sigmamini.vercel.app');
  const cleanUser = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');

  return (
    <PortalShell showCreateCta={false}>
      <div className="max-w-2xl mx-auto">
        <div className="mb-8 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-sky-400 mb-2">
            5-Step Hosted Bot Studio
          </p>
          <h1 className="text-2xl sm:text-4xl font-black text-white">Create Your Own Bot</h1>
          <div className="mt-5 grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((s) => (
              <div
                key={s}
                className={`h-2 rounded-full transition-all ${
                  createdDone || step > s
                    ? 'bg-emerald-400'
                    : step === s
                    ? 'bg-sky-400'
                    : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            {createdDone ? '🎉 Live & Published!' : `Step ${step} of 5`}
          </p>
        </div>

        <div className="rounded-3xl border border-sky-500/20 bg-slate-900/75 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
          {createdDone ? (
            <div className="space-y-5 text-center">
              <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
              <h2 className="text-2xl font-black text-white">@{cleanUser} Bot Site Published!</h2>
              <p className="text-sm text-slate-300">
                Aapki custom branding save ho chuki hai. Free plan par <strong>0 slots</strong> hote hain — <strong>15 friends ko connect</strong> karwa ke turant <strong>8 PRO bots</strong> unlock karein!
              </p>

              <div className="space-y-3 text-left">
                {[
                  { key: 'public', label: 'Public Bot Pair Site', url: `${origin}/${cleanUser}` },
                  { key: 'admin', label: 'Creator Admin Panel', url: `${origin}/admin${cleanUser}` },
                  { key: 'ref', label: 'Your Referral Link (Earn 15 -> 8 Bots)', url: `${origin}/${cleanUser}?refq=${cleanUser}` }
                ].map((item) => (
                  <div key={item.key} className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase text-sky-400">{item.label}</p>
                      <p className="text-xs sm:text-sm font-mono text-white truncate">{item.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.key, item.url)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey === item.key ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === item.key ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href={`/admin${cleanUser}`}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm inline-flex items-center gap-2"
                >
                  <span>Open Admin Dashboard</span>
                  <ExternalLink className="w-4 h-4" />
                </Link>
                <Link
                  href={`/${cleanUser}`}
                  className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-sm"
                >
                  Preview Pair Page
                </Link>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
                  ❌ {error}
                </div>
              )}

              {step === 1 && (
                <form onSubmit={handleStep1} className="space-y-4">
                  <h2 className="text-xl font-bold text-white">Step 1: Account & Custom Username</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Username Slug (aapki site URL banegi)</label>
                    <div className="flex items-center rounded-xl bg-slate-950 border border-slate-700 overflow-hidden">
                      <span className="px-3 py-3 text-xs font-mono text-slate-400 bg-slate-900 border-r border-slate-800">minibot.site/</span>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                        placeholder="mrsaqib"
                        className="flex-1 px-3 py-3 bg-transparent outline-none text-white font-mono text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Password (min 6 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none text-white text-sm"
                    />
                  </div>
                  {refCode && (
                    <p className="text-xs text-emerald-300">🎁 Referral attached: <strong className="font-mono">{refCode}</strong></p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>Create Account & Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-center text-xs text-slate-400">
                    Pehle se account hai? <Link href="/login" className="text-sky-400 hover:underline">Admin Login karein</Link>
                  </p>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleStep2} className="space-y-4">
                  <h2 className="text-xl font-bold text-white">Step 2: Bot Name & Owner Name</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Bot Name</label>
                    <input
                      type="text"
                      required
                      value={botName}
                      onChange={(e) => setBotName(e.target.value)}
                      placeholder="SAQIB MINI MD"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Owner Display Name</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="MR SAQIB"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none text-white text-sm"
                    />
                  </div>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(1)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold inline-flex items-center gap-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="flex-1 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Next Step</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <form onSubmit={handleStep3} className="space-y-4">
                  <h2 className="text-xl font-bold text-white">Step 3: Owner WhatsApp Number</h2>
                  <p className="text-xs text-slate-400">Is number ko aapke hosted bots par owner permissions milengi.</p>
                  <input
                    type="tel"
                    required
                    value={ownerNumber}
                    onChange={(e) => setOwnerNumber(e.target.value)}
                    placeholder="923438673242"
                    className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none font-mono text-white text-sm"
                  />
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(2)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold inline-flex items-center gap-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="flex-1 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Save & Next</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 4 && (
                <form onSubmit={handleStep4} className="space-y-4">
                  <h2 className="text-xl font-bold text-white">Step 4: Menu Picture (ImageKit CDN)</h2>
                  <ImageKitUploader currentUrl={menuPicUrl} onUploaded={setMenuPicUrl} />
                  <div className="flex gap-3 pt-2">
                    <button type="button" onClick={() => setStep(3)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold inline-flex items-center gap-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="flex-1 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>{menuPicUrl ? 'Save Image & Next' : 'Skip Photo & Next'}</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 5 && (
                <form onSubmit={handleStep5} className="space-y-4">
                  <h2 className="text-xl font-bold text-white">Step 5: WhatsApp Channel Link (View Channel)</h2>
                  <p className="text-xs text-slate-400">
                    Apna WhatsApp Channel URL daalein — aapke bots ki messages &amp; menus mein &quot;View channel&quot; button par yahi link open hoga.
                  </p>
                  <input
                    type="text"
                    value={channelLink}
                    onChange={(e) => setChannelLink(e.target.value)}
                    placeholder="https://whatsapp.com/channel/0029VbDzLTD1iUxe8Hsv1D0M"
                    className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none font-mono text-white text-sm"
                  />
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(4)} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold inline-flex items-center gap-1">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>🚀 Publish My Hosted Bot</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </PortalShell>
  );
}
