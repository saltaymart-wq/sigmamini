import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'WhatsApp MD Bot — BotMD',
  robots: { index: false, follow: true },
  alternates: { canonical: '/' }
};

export default function GiveawayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
