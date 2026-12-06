import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'WhatsApp MD Bot Giveaway — BotMD',
  description:
    'Compete in the live BotMD WhatsApp Bot & MD Bot giveaway leaderboard and track verified referrals.',
  alternates: { canonical: '/giveaway' }
};

export default function GiveawayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
