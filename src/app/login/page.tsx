'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { Loader2, Lock } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (authErr || !data?.user) {
        throw new Error(authErr?.message || 'Invalid credentials.');
      }

      const usernameMeta = data.user.user_metadata?.username;
      if (usernameMeta) {
        router.push(`/admin${usernameMeta}`);
        return;
      }

      const { data: row } = await supabase
        .from('creators')
        .select('username')
        .eq('id', data.user.id)
        .maybeSingle();

      router.push(row?.username ? `/admin${row.username}` : '/create');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PortalShell>
      <div className="max-w-md mx-auto rounded-3xl border border-sky-500/20 bg-slate-900/75 backdrop-blur-xl p-7 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="h-10 w-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
            <Lock className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">Creator Admin Login</h1>
            <p className="text-xs text-slate-400">Apni 8-slot PRO dashboard &amp; branding open karein</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
            ❌ {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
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
            <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 outline-none text-white text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>Sign In to Admin Panel</span>
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Naya bot banana hai? <Link href="/create" className="text-sky-400 font-semibold hover:underline">Create Your Own Bot</Link>
        </p>
      </div>
    </PortalShell>
  );
}
