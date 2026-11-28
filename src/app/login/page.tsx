'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { getSupabaseBrowser, getFreshSession, resolveCreatorUsernameForUser } from '@/lib/supabaseClients';
import { Loader2, Lock } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    try {
      const savedEmail = localStorage.getItem('sigma_last_email');
      if (savedEmail) setEmail(savedEmail);
    } catch {
      // ignore storage access issues
    }

    (async () => {
      try {
        const supabase = getSupabaseBrowser();
        const session = await getFreshSession();
        if (session?.user && active) {
          const slug = await resolveCreatorUsernameForUser(supabase, session.user);
          router.replace(slug ? `/admin${slug}` : '/create');
          return;
        }
      } catch {
        // show login form on fallback
      } finally {
        if (active) setCheckingSession(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogin(e: React.FormEvent) {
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
        throw new Error(authErr?.message || 'Invalid credentials.');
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

  if (checkingSession) {
    return (
      <PortalShell showCreateCta={false} compact>
        <div className="py-20 text-center">
          <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-[#5c708e]">Restoring your studio session...</p>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell showCreateCta={false} compact>
      <div className="frosted-ios-card rounded-[28px] p-6 sm:p-7">
        <div className="frosted-segmented p-1 rounded-full grid grid-cols-2 gap-1 mb-5">
          <Link
            href="/create"
            className="h-10 rounded-full text-xs sm:text-sm font-bold text-[#4c607e] flex items-center justify-center"
          >
            Create Account
          </Link>
          <span className="h-10 rounded-full text-xs sm:text-sm font-bold frosted-seg-active flex items-center justify-center">
            Login
          </span>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-2xl frosted-mint-card flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-[#0b8d70]" />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#141d30]">Bot Studio Login</h1>
            <p className="text-xs text-[#526582]">Apne bot slots &amp; branding manage karein</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 frosted-blush-card rounded-2xl p-3 text-xs font-semibold text-[#9a2b37]">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-3.5">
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
            <span>Sign In</span>
          </button>
        </form>
      </div>
    </PortalShell>
  );
}
