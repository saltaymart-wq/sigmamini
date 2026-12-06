import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'WhatsApp Bot Referral & Giveaway Leaderboard — BotMD',
  description:
    'Join the BotMD WhatsApp MD Bot referral giveaway. Share your link, track verified bot connections, and win prizes on the live leaderboard.',
  alternates: { canonical: '/referral' }
};

export default function ReferralLayout({ children }: { children: React.ReactNode }) {
  return children;
}
