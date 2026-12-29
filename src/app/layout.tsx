import type { Metadata, Viewport } from 'next';
import './globals.css';

const SITE_URL = 'https://www.botmd.site';
const PREVIEW_IMG = `${SITE_URL}/saqib-md-preview.jpg`;

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#10b981'
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'WhatsApp MD — Free 24/7 WhatsApp MD Bot & Pairing Code | BotMD',
    template: '%s | WhatsApp MD — BotMD'
  },
  description:
    'WhatsApp MD (Multi-Device) Bot free 24/7 online — zero VPS or Termux. Pair your WhatsApp MD Bot across 80 cloud nodes with 700+ AI, media downloader & group commands via 8-digit pairing code or QR.',
  keywords: [
    'whatsapp md',
    'whatsapp md bot',
    'whatsapp bot',
    'md bot',
    'free whatsapp md bot',
    '24/7 whatsapp md',
    'whatsapp multi-device bot',
    'whatsapp bot pairing code',
    'whatsapp ai bot',
    'create whatsapp bot',
    'saqib md',
    'sigma mini bot',
    'botmd'
  ],
  authors: [{ name: 'Muhammad Saqib (Mr Saqib)', url: 'https://www.mrsaqib.me/' }],
  creator: 'Muhammad Saqib',
  publisher: 'BotMD (MR SAQIB MD)',
  alternates: {
    canonical: '/'
  },
  verification: {
    google: 'j-ifpxYSIZFsH8xvM_yB6NrsfKm9on-ppb0rAR60HFw'
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1
    }
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'WhatsApp MD · BotMD',
    title: 'WhatsApp MD — Free 24/7 WhatsApp MD Bot & Pairing Code | BotMD',
    description:
      'Run a free 24/7 WhatsApp MD Bot online with 700+ AI, downloader & group moderation commands across 80 cloud nodes using an 8-digit pairing code.',
    images: [
      {
        url: PREVIEW_IMG,
        width: 1200,
        height: 630,
        alt: 'BotMD — Free 24/7 WhatsApp Bot & MD Bot Pairing'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WhatsApp MD — Free 24/7 WhatsApp MD Bot & Pairing Code | BotMD',
    description:
      'Pair a free 24/7 WhatsApp MD Bot online via 8-digit pairing code or QR — 60 Main + 20 Mini Cloud Nodes, zero VPS required.',
    images: [PREVIEW_IMG]
  }
};

const JSON_LD_GRAPH = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: 'BotMD — Free WhatsApp Bot & MD Bot',
      alternateName: ['BotMD', 'WhatsApp MD Bot', 'Saqib MD', 'Sigma Mini Bot'],
      description:
        'Free 24/7 cloud-hosted WhatsApp Bot and Multi-Device (MD) Bot pairing platform with 700+ commands and custom bot creation.'
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'MR SAQIB MD / BotMD',
      url: SITE_URL,
      logo: `${SITE_URL}/avatar.png`,
      sameAs: [
        `${SITE_URL}/press`,
        'https://www.mrsaqib.me/',
        'https://www.mrsaqib.me/press'
      ],
      founder: {
        '@type': 'Person',
        name: 'Muhammad Saqib',
        url: 'https://www.mrsaqib.me/'
      }
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#software`,
      name: 'WhatsApp MD Bot — Free 24/7 Multi-Device Bot (BotMD · Saqib MD)',
      alternateName: [
        'WhatsApp MD',
        'WhatsApp MD Bot',
        'WhatsApp Bot',
        'MD Bot',
        'Free WhatsApp Bot',
        'Multi-Device WhatsApp Bot',
        'WhatsApp AI Bot',
        'Saqib MD',
        'Sigma Mini Bot'
      ],
      applicationCategory: 'CommunicationApplication',
      operatingSystem: 'All (Web, Android, iOS, Windows, macOS)',
      url: SITE_URL,
      image: [PREVIEW_IMG, `${SITE_URL}/avatar.png`],
      publisher: { '@id': `${SITE_URL}/#organization` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock'
      },
      description:
        'Connect a free 24/7 WhatsApp Bot and Multi-Device MD Bot online across 60 Main Bot nodes and 20 Mini Bot cloud nodes using an 8-digit pairing code or QR scan with zero VPS or Termux setup.'
    },
    {
      '@type': 'HowTo',
      name: 'How to Connect a Free 24/7 WhatsApp Bot / MD Bot Online',
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Choose Main MD Bot or Mini Bot',
          text: 'Select the 60-node Main WhatsApp MD Bot or 20-node Sigma Mini Bot cluster on botmd.site.'
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Generate 8-Digit Pairing Code',
          text: 'Enter your WhatsApp phone number with country code to generate an instant 8-digit pairing code or scan the QR.'
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Link in WhatsApp Settings',
          text: 'Open WhatsApp -> Linked Devices -> Link with phone number instead and enter the pairing code to activate your 24/7 MD Bot.'
        }
      ]
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is a WhatsApp MD Bot and how do I connect it free?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'A WhatsApp MD (Multi-Device) Bot runs on cloud WebSockets without needing your phone online. Visit https://www.botmd.site/, choose Main MD Bot or Mini Bot, enter your WhatsApp number with country code, and enter the 8-digit code in WhatsApp -> Linked Devices.'
          }
        },
        {
          '@type': 'Question',
          name: 'Does the WhatsApp Bot stay online 24/7 without VPS or Termux?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. BotMD hosts your WhatsApp MD Bot on an 80-node cloud cluster (60 Main + 20 Mini nodes), keeping it online 24/7 with zero VPS, Heroku, or Termux setup.'
          }
        },
        {
          '@type': 'Question',
          name: 'Can I create my own branded WhatsApp MD Bot site?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Visit https://www.botmd.site/create to launch your own custom-branded WhatsApp Mini Bot portal with your bot name, owner number, menu picture, and channel link.'
          }
        }
      ]
    }
  ]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://sigmamini-production.up.railway.app" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://sigmaminibot-8fdafb0f00ef.herokuapp.com" />
        <link rel="preload" as="image" href="/newyear2027.png" />
        <link
          rel="preload"
          as="style"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css"
          integrity="sha512-SnH5WK+bZxgPHs44uWIX+LLJAJ9/2PkPKZ5QiAj6Ta86w+fsb2TkcmfRyVX3pBnMFcV7oQPJkl9QevSCWr3W6A=="
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
        />
        <link rel="alternate" type="text/markdown" href="/llms.txt" title="LLM Summary Index" />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css"
          integrity="sha512-SnH5WK+bZxgPHs44uWIX+LLJAJ9/2PkPKZ5QiAj6Ta86w+fsb2TkcmfRyVX3pBnMFcV7oQPJkl9QevSCWr3W6A=="
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(JSON_LD_GRAPH).replace(/</g, '\\u003c')
          }}
        />
      </head>
      <body className="antialiased selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
