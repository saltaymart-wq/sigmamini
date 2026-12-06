import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Press Kit & Verified Facts — WhatsApp MD Bot (BotMD · Saqib MD)',
  description:
    'Official Press Kit, verified brand facts, architecture specs (123 cloud nodes, 700+ commands), media assets, and editorial boilerplate for WhatsApp MD & BotMD by Muhammad Saqib.',
  keywords: [
    'whatsapp md press kit',
    'whatsapp md bot',
    'whatsapp md',
    'botmd press',
    'saqib md',
    'sigma mini bot',
    'muhammad saqib whatsapp bot'
  ],
  alternates: { canonical: '/press' },
  openGraph: {
    title: 'Press Kit & Verified Facts — WhatsApp MD Bot (BotMD)',
    description:
      'Verified technical specs, media assets, and official statements for BotMD — Free 24/7 WhatsApp MD Bot platform.',
    type: 'website',
    url: 'https://www.botmd.site/press'
  }
};

export default function PressLayout({ children }: { children: React.ReactNode }) {
  return children;
}
