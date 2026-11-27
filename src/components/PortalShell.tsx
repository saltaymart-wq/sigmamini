import Link from 'next/link';
import { Bot, Sparkles, ShieldCheck, LogIn } from 'lucide-react';

export function PortalShell({
  children,
  brandName = 'SIGMA MINI',
  showCreateCta = true
}: {
  children: React.ReactNode;
  brandName?: string;
  showCreateCta?: boolean;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-sky-500/15 bg-slate-950/80 backdrop-blur-xl">
        <nav
          aria-label="Primary"
          className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3"
        >
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shadow-sky-500/25">
              <Bot className="w-5 h-5 text-white" />
            </span>
            <span className="font-extrabold tracking-tight text-white text-base sm:text-lg">
              {brandName}
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-200 border border-slate-700/80 hover:border-sky-500/50 hover:bg-slate-900/70 transition"
            >
              <LogIn className="w-4 h-4 text-sky-400" />
              <span>Admin Login</span>
            </Link>
            {showCreateCta && (
              <Link
                href="/create"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 shadow-lg shadow-sky-500/25 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Create Your Own Bot</span>
              </Link>
            )}
          </div>
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {children}
      </main>

      <footer className="border-t border-slate-800/70 bg-slate-950/60 py-6 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>SIGMA MINI 40-Server Multi-Tenant Cloud Engine • Powered by MR SAQIB</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/create" className="hover:text-sky-300 transition">Create Bot</Link>
            <Link href="/login" className="hover:text-sky-300 transition">Creator Admin</Link>
            <a href="https://mrsaqib.me/pair" target="_blank" rel="noopener noreferrer" className="hover:text-sky-300 transition">
              Main Bot Cluster
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
