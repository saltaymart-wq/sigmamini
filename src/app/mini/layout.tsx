import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sigma Mini WhatsApp Bot — 74 Cloud Nodes Multi-Device Hosting',
  description:
    'Launch and pair ultra-fast Sigma Mini WhatsApp MD Bot across 74 cloud nodes. Free 24/7 WhatsApp bot hosting with custom branding and instant pairing code.',
  alternates: { canonical: '/mini' }
};

export default function MiniLayout({ children }: { children: React.ReactNode }) {
  return children;
}
