import type { Metadata } from 'next';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_PORTAL_URL || 'https://sigmamini.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'SIGMA MINI — Create Your Own WhatsApp Bot in 5 Steps',
  description:
    'Launch your own branded WhatsApp multi-device bot site with custom Name, Owner Number, ImageKit Menu Artwork, and Channel link across 40 ultra-fast servers.',
  openGraph: {
    title: 'SIGMA MINI — Create Your Own WhatsApp Bot',
    description: 'Build your custom WhatsApp bot in 5 easy steps & host up to 8 PRO bots.',
    type: 'website',
    url: SITE_URL
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIGMA MINI — Create Your Own Bot',
    description: 'Create and host your own branded WhatsApp multi-device bot.'
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
