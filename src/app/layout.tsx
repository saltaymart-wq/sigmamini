import type { Metadata } from 'next';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_PORTAL_URL || 'https://www.botmd.site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Free 24/7 WhatsApp Bot — Instant Pairing Code & QR | Saqib MD',
  description:
    'Connect a free 24/7 WhatsApp Bot online with zero VPS or Termux. Pair Multi-Device WhatsApp AI Bot, HD media downloader & 700+ commands across 123 cloud nodes via 8-digit pairing code.',
  openGraph: {
    title: 'Free 24/7 WhatsApp Bot — Instant Pairing Code & QR | Saqib MD',
    description: 'Run a free 24/7 multi-device WhatsApp Bot online with 700+ AI, downloader & group moderation commands across 123 cloud nodes.',
    type: 'website',
    url: SITE_URL
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free 24/7 WhatsApp Bot — Instant Pairing Code & QR | Saqib MD',
    description: 'Pair a free 24/7 multi-device WhatsApp Bot online via 8-digit pairing code — 49 Main + 74 Mini Cloud Nodes.'
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css"
          integrity="sha512-SnH5WK+bZxgPHs44uWIX+LLJAJ9/2PkPKZ5QiAj6Ta86w+fsb2TkcmfRyVX3pBnMFcV7oQPJkl9QevSCWr3W6A=="
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
        />
      </head>
      <body className="antialiased selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
