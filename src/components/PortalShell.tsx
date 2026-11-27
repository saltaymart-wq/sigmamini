import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { AmbientOrbs } from './AmbientOrbs';

export function PortalShell({
  children,
  brandName = 'SIGMA MINI',
  showCreateCta = true,
  compact = false
}: {
  children: React.ReactNode;
  brandName?: string;
  showCreateCta?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="min-h-dvh relative flex flex-col text-[#141d30]">
      <AmbientOrbs />

      <header className="relative z-20 w-full max-w-[540px] lg:max-w-5xl mx-auto px-4 pt-4 pb-2">
        <nav
          aria-label="Primary"
          className="frosted-ios-card rounded-[22px] px-4 h-14 flex items-center justify-between gap-3"
        >
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="sigma-brand-mark w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-white text-[15px] font-black leading-none shrink-0"
            >
              Σ
            </span>
            <span className="font-extrabold tracking-tight text-[#141d30] text-[16px] sm:text-[17px] truncate">
              {brandName}
            </span>
          </Link>

          {showCreateCta && (
            <Link
              href="/create"
              className="cta-liquid-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] sm:text-[13px] font-bold text-white whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Create Bot</span>
            </Link>
          )}
        </nav>
      </header>

      <main
        className={`relative z-10 flex-1 w-full mx-auto px-4 py-4 sm:py-7 ${
          compact ? 'max-w-[500px]' : 'max-w-[540px] lg:max-w-5xl'
        }`}
      >
        {children}
      </main>

      <footer className="relative z-10 w-full max-w-[540px] lg:max-w-5xl mx-auto px-4 pt-2 pb-6">
        <div className="text-center text-[11.5px] font-medium text-[#5c708e] flex flex-wrap items-center justify-center gap-2">
          <span>{brandName} · Powered by MR SAQIB</span>
          {showCreateCta && (
            <>
              <span aria-hidden="true">·</span>
              <Link href="/create" className="text-[#0b8d70] font-semibold hover:underline">
                Create Your Own Bot
              </Link>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
