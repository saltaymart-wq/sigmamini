'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PortalShell } from '@/components/PortalShell';
import { ImageKitUploader } from '@/components/ImageKitUploader';
import { getSupabaseBrowser, getFreshSession, resolveCreatorUsernameForUser, fetchWithFreshAuth } from '@/lib/supabaseClients';
import { apiUrl } from '@/lib/clientHelpers';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Copy, Check, ExternalLink } from 'lucide-react';

export default function CreateBotPage() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [refCode, setRefCode] = useState('');

  const [botName, setBotName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerNumber, setOwnerNumber] = useState('');
  const [menuPicUrl, setMenuPicUrl] = useState('');
  const [channelLink, setChannelLink] = useState('');
  const [channelJid, setChannelJid] = useState('');
  const [channelName, setChannelName] = useState('');
  const [quotaSettings, setQuotaSettings] = useState({ freeMaxBots: 1, proMaxBots: 8, proReferralsRequired: 15 });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [existingUsername, setExistingUsername] = useState('');
  const [createdDone, setCreatedDone] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    let active = true;
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      const fromUrl = (q.get('refq') || q.get('ref') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const m = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/);
      const fromCookie = m?.[1] ? decodeURIComponent(m[1]).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') : '';
      const resolved = fromUrl || fromCookie;
      if (resolved.length >= 3 && resolved.length <= 24) {
        setRefCode(resolved);
      }

      try {
        const savedEmail = localStorage.getItem('sigma_last_email');
        if (savedEmail) setEmail((prev) => prev || savedEmail);
      } catch {
        // ignore
      }

      (async () => {
        try {
          const supabase = getSupabaseBrowser();
          const session = await getFreshSession();
          if (session?.user && active) {
            const slug = await resolveCreatorUsernameForUser(supabase, session.user);
            if (slug && active) setExistingUsername(slug);
          }
        } catch {
          // ignore
        }
      })();

      fetch(apiUrl('/api/workers/stats'))
        .then((r) => r.json())
        .then((d) => {
          if (d?.quotaSettings && active) {
            setQuotaSettings({
              freeMaxBots: Number(d.quotaSettings.freeMaxBots ?? 1),
              proMaxBots: Number(d.quotaSettings.proMaxBots ?? 8),
              proReferralsRequired: Number(d.quotaSettings.proReferralsRequired ?? 15)
            });
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  async function savePatch(fields: Record<string, unknown>) {
    const cleanUser = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const res = await fetchWithFreshAuth(apiUrl(`/api/creators/${encodeURIComponent(cleanUser)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields)
    });
    if (!res) throw new Error('Login session expired — please login again.');
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || 'Could not save settings.');
  }

  async function handleInlineLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      const trimmedEmail = email.trim();
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password
      });
      if (authErr || !data?.user) {
        throw new Error(authErr?.message || 'Invalid email or password.');
      }
      try {
        localStorage.setItem('sigma_last_email', trimmedEmail);
      } catch {
        // ignore
      }
      const slug = await resolveCreatorUsernameForUser(supabase, data.user);
      router.replace(slug ? `/admin${slug}` : '/create');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!/^[a-z0-9_-]{3,24}$/.test(cleanUser)) {
      setError('Username 3-24 characters ka hona chahiye (sirf a-z, 0-9, -, _).');
      return;
    }
    setLoading(true);
    try {
      let devId = '';
      try {
        devId = localStorage.getItem('sigma_device_id') || '';
        if (!devId) {
          devId = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
          localStorage.setItem('sigma_device_id', devId);
        }
      } catch {
        // ignore
      }

      const res = await fetch(apiUrl('/api/auth/signup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          username: cleanUser,
          botName: botName || `${cleanUser.toUpperCase()} BOT`,
          ownerName: ownerName || cleanUser,
          ownerNumber: ownerNumber.trim() || '923000000000',
          referralCode: refCode,
          deviceId: devId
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

      try {
        localStorage.setItem('sigma_last_email', email.trim());
      } catch {
        // ignore
      }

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
      setError(err instanceof Error ? err.message : 'Could not save photo.');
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
        const resCh = await fetch(apiUrl('/api/resolve-channel'), {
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

  const origin = typeof window !== 'undefined' ? window.location.origin : (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://www.botmd.site');
  const cleanUser = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');

  return (
    <PortalShell showCreateCta={false} compact>
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full frosted-mint-card text-[11px] font-extrabold uppercase tracking-wider text-[#0b8d70]">
            Hosted Bot Studio
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#141d30]">
            {authMode === 'login' && step === 1 ? 'Welcome Back' : 'Create Your Own Bot'}
          </h1>

          {(authMode === 'signup' || step > 1) && (
            <div className="pt-2 space-y-1.5">
              <div className="grid grid-cols-5 gap-1.5 max-w-xs mx-auto">
                {[1, 2, 3, 4, 5].map((s) => (
                  <div
                    key={s}
                    className={`h-2 rounded-full transition-all ${
                      createdDone || step > s
                        ? 'bg-[#0ec89c]'
                        : step === s
                        ? 'bg-[#226bff]'
                        : 'bg-white/60 border border-white/80'
                    }`}
                  />
                ))}
              </div>
              <p className="text-[11.5px] font-semibold text-[#5c708e]">
                {createdDone ? 'Ready & Published!' : `Step ${step} of 5`}
              </p>
            </div>
          )}
        </div>

        <div className="frosted-ios-card rounded-[28px] p-5 sm:p-7">
          {createdDone ? (
            <div className="space-y-4 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl frosted-mint-card flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#0b8d70]" />
              </div>
              <div>
                <h2 className="text-xl font-black text-[#141d30]">@{cleanUser} Live Ho Gaya!</h2>
                <p className="text-xs sm:text-sm text-[#526582] mt-1">
                  Free plan par aapko <strong>{quotaSettings.freeMaxBots} custom bot {quotaSettings.freeMaxBots === 1 ? 'slot' : 'slots'}</strong> mil {quotaSettings.freeMaxBots === 1 ? 'gaya hai' : 'gaye hain'} — <strong>{quotaSettings.proReferralsRequired} friends</strong> ko connect karwa ke <strong>{quotaSettings.proMaxBots} PRO bots</strong> unlock karein.
                </p>
              </div>

              <div className="space-y-2.5 text-left">
                {[
                  { key: 'public', label: 'Your Bot Pair Site', url: `${origin}/${cleanUser}` },
                  { key: 'ref', label: `Referral Link (${quotaSettings.proReferralsRequired} Refs = ${quotaSettings.proMaxBots} Bots)`, url: `https://mrsaqib.me/bot?ref=${cleanUser}` },
                  { key: 'admin', label: 'Manage / Edit Panel', url: `${origin}/admin${cleanUser}` }
                ].map((item) => (
                  <div key={item.key} className="glass-subpanel rounded-2xl p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-extrabold uppercase text-[#0b8d70]">{item.label}</p>
                      <p className="text-xs font-mono font-semibold text-[#141d30] truncate">{item.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.key, item.url)}
                      className="px-3 py-1.5 rounded-full frosted-seg-active text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedKey === item.key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === item.key ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-1 grid grid-cols-2 gap-2.5">
                <a
                  href={`/${cleanUser}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cta-liquid-btn h-11 rounded-2xl text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                >
                  <span>Open Pair Site</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <Link
                  href={`/admin${cleanUser}`}
                  className="glass-control h-11 rounded-2xl text-[#141d30] font-bold text-xs sm:text-sm flex items-center justify-center"
                >
                  Manage Studio
                </Link>
              </div>
            </div>
          ) : (
            <>
              {step === 1 && existingUsername && (
                <div className="mb-4 frosted-mint-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#141d30]">
                      Already Logged In as @{existingUsername}
                    </p>
                    <p className="text-[11px] text-[#455a76]">
                      Aapka session saved hai — dubara login karne ki zaroorat nahi.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/admin${existingUsername}`}
                      className="cta-liquid-btn h-9 px-3.5 rounded-full text-white text-xs font-bold inline-flex items-center"
                    >
                      Open Studio
                    </Link>
                    <a
                      href={`/${existingUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-control h-9 px-3 rounded-full text-xs font-bold text-[#141d30] inline-flex items-center gap-1"
                    >
                      <span>Pair Site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="frosted-segmented p-1 rounded-full grid grid-cols-2 gap-1 mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setError('');
                    }}
                    className={`h-10 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
                      authMode === 'signup' ? 'frosted-seg-active' : 'text-[#4c607e]'
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setError('');
                    }}
                    className={`h-10 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
                      authMode === 'login' ? 'frosted-seg-active' : 'text-[#4c607e]'
                    }`}
                  >
                    Login
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 frosted-blush-card rounded-2xl p-3 text-xs font-semibold text-[#9a2b37]">
                  {error}
                </div>
              )}

              {step === 1 && authMode === 'login' && (
                <form onSubmit={handleInlineLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-medium placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Password</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-medium placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="cta-liquid-btn w-full h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>Sign In &amp; Open My Bot</span>
                  </button>
                </form>
              )}

              {step === 1 && authMode === 'signup' && (
                <form onSubmit={handleStep1} className="space-y-3.5">
                  {refCode && (
                    <div className="frosted-mint-card rounded-2xl px-3.5 py-2 text-xs font-bold text-[#0b8d70]">
                      🎁 Referred by @{refCode} — Bot connect karne par referral count ho jayega
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Username</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-4 text-sm font-bold text-[#0b8d70]">@</span>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                        placeholder="your username"
                        className="frosted-input w-full h-12 pl-8 pr-4 rounded-2xl font-mono text-sm font-semibold placeholder:text-[#8ea0b8]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-medium placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Password (min 6 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-medium placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  {refCode && (
                    <p className="text-xs font-bold text-[#0b8d70] px-1">Referral attached: @{refCode}</p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="cta-liquid-btn w-full h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleStep2} className="space-y-4">
                  <h2 className="text-lg font-extrabold text-[#141d30]">Bot &amp; Owner Name</h2>
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Bot Name</label>
                    <input
                      type="text"
                      required
                      value={botName}
                      onChange={(e) => setBotName(e.target.value)}
                      placeholder="your bot name"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-semibold placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#3d506b] mb-1.5">Owner Name</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="your owner name"
                      className="frosted-input w-full h-12 px-4 rounded-2xl text-sm font-semibold placeholder:text-[#8ea0b8]"
                    />
                  </div>
                  <div className="flex gap-2.5 pt-1">
                    <button type="button" onClick={() => setStep(1)} className="glass-control h-12 px-4 rounded-2xl text-[#141d30] text-sm font-bold inline-flex items-center gap-1 cursor-pointer">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="cta-liquid-btn flex-1 h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Next</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <form onSubmit={handleStep3} className="space-y-4">
                  <h2 className="text-lg font-extrabold text-[#141d30]">Owner WhatsApp Number</h2>
                  <p className="text-xs text-[#526582]">Is number ko aapke hosted bot par full owner commands milenge.</p>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={ownerNumber}
                    onChange={(e) => setOwnerNumber(e.target.value)}
                    placeholder="923001234567"
                    className="frosted-input w-full h-12 px-4 rounded-2xl font-mono text-sm font-semibold placeholder:text-[#8ea0b8]"
                  />
                  <div className="flex gap-2.5 pt-1">
                    <button type="button" onClick={() => setStep(2)} className="glass-control h-12 px-4 rounded-2xl text-[#141d30] text-sm font-bold inline-flex items-center gap-1 cursor-pointer">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="cta-liquid-btn flex-1 h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Save &amp; Next</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 4 && (
                <form onSubmit={handleStep4} className="space-y-4">
                  <h2 className="text-lg font-extrabold text-[#141d30]">Bot Menu Picture</h2>
                  <ImageKitUploader currentUrl={menuPicUrl} onUploaded={setMenuPicUrl} />
                  <div className="flex gap-2.5 pt-1">
                    <button type="button" onClick={() => setStep(3)} className="glass-control h-12 px-4 rounded-2xl text-[#141d30] text-sm font-bold inline-flex items-center gap-1 cursor-pointer">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="cta-liquid-btn flex-1 h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>{menuPicUrl ? 'Save Photo' : 'Skip Photo'}</span> <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {step === 5 && (
                <form onSubmit={handleStep5} className="space-y-4">
                  <h2 className="text-lg font-extrabold text-[#141d30]">WhatsApp Channel Link</h2>
                  <p className="text-xs text-[#526582]">
                    Aapke bot ke messages mein &quot;View channel&quot; par yahi link open hoga.
                  </p>
                  <input
                    type="text"
                    value={channelLink}
                    onChange={(e) => setChannelLink(e.target.value)}
                    placeholder="https://whatsapp.com/channel/0029VbDzLTD1iUxe8Hsv1D0M"
                    className="frosted-input w-full h-12 px-4 rounded-2xl font-mono text-xs sm:text-sm font-semibold placeholder:text-[#8ea0b8]"
                  />
                  <div className="flex gap-2.5 pt-1">
                    <button type="button" onClick={() => setStep(4)} className="glass-control h-12 px-4 rounded-2xl text-[#141d30] text-sm font-bold inline-flex items-center gap-1 cursor-pointer">
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button type="submit" disabled={loading} className="cta-liquid-btn flex-1 h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      <span>Publish My Bot</span>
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
