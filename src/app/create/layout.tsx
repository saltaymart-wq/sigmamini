import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Create Your Own WhatsApp MD Bot in 5 Steps — Free Bot Builder',
  description:
    'Create your own branded WhatsApp Bot & MD Bot site in 5 steps. Set custom bot name, owner number, menu artwork, and WhatsApp channel link free.',
  alternates: { canonical: '/create' }
};

export default function CreateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
