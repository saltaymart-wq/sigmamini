import type { Metadata } from 'next';

const SITE_URL = 'https://www.botmd.site';
const PAGE_URL = `${SITE_URL}/create`;
const PREVIEW_IMG = `${SITE_URL}/saqib-md-preview.jpg`;

export const metadata: Metadata = {
  title: {
    absolute: 'Create Your Own Bot Free — WhatsApp MD Bot Maker & 24/7 Hosting | BotMD'
  },
  description:
    'Create your own WhatsApp Bot and Multi-Device (MD) Bot free in 5 steps on BotMD. Launch your own branded bot website, custom bot name, owner number, menu artwork, and 24/7 cloud hosting with zero coding or VPS.',
  keywords: [
    'create your own bot',
    'create your own whatsapp bot',
    'create whatsapp bot free',
    'whatsapp bot maker',
    'free whatsapp bot builder',
    'make your own whatsapp bot',
    'create md bot',
    'whatsapp multi-device bot creator',
    'hosted whatsapp bot',
    'sigma mini bot creator',
    'botmd create'
  ],
  alternates: {
    canonical: '/create'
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
    url: PAGE_URL,
    siteName: 'BotMD — Create Your Own Bot',
    title: 'Create Your Own Bot Free — WhatsApp MD Bot Builder | BotMD',
    description:
      'Build and launch your own branded 24/7 WhatsApp MD Bot in 5 steps. Custom @username pair site, owner controls, menu artwork & instant 8-digit pairing.',
    images: [
      {
        url: PREVIEW_IMG,
        width: 1200,
        height: 630,
        alt: 'Create Your Own WhatsApp MD Bot Free — BotMD Hosted Bot Studio'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Create Your Own Bot Free — WhatsApp MD Bot Builder | BotMD',
    description:
      'Launch your own branded 24/7 WhatsApp MD Bot in 5 simple steps — zero VPS, zero Termux, free cloud hosting.',
    images: [PREVIEW_IMG]
  }
};

const CREATE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${PAGE_URL}#webpage`,
      url: PAGE_URL,
      name: 'Create Your Own Bot Free — WhatsApp MD Bot Maker | BotMD',
      description:
        'Create your own branded 24/7 WhatsApp MD Bot online in 5 steps without coding, Termux, or VPS servers.',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      breadcrumb: { '@id': `${PAGE_URL}#breadcrumb` },
      inLanguage: 'en-US'
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'BotMD Home',
          item: SITE_URL
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Create Your Own Bot',
          item: PAGE_URL
        }
      ]
    },
    {
      '@type': 'WebApplication',
      '@id': `${PAGE_URL}#app`,
      name: 'BotMD Studio — Create Your Own WhatsApp Bot',
      url: PAGE_URL,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'All (Web, Android, iOS, Windows, macOS)',
      isAccessibleForFree: true,
      browserRequirements: 'Requires JavaScript. Works in any modern browser.',
      image: PREVIEW_IMG,
      publisher: { '@id': `${SITE_URL}/#organization` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock'
      },
      featureList: [
        'Create a custom-branded WhatsApp MD Bot site at botmd.site/your-username',
        'Set custom Bot Name, Owner Name, and Owner WhatsApp Number',
        'Upload custom Menu Picture and attach your WhatsApp Channel link',
        'Manage bot settings and pair devices via dedicated Admin Studio',
        '24/7 multi-device cloud hosting across 80 nodes with zero VPS or Termux'
      ]
    },
    {
      '@type': 'HowTo',
      '@id': `${PAGE_URL}#howto`,
      name: 'How to Create Your Own WhatsApp Bot Free in 5 Steps',
      description:
        'Step-by-step guide to creating and publishing your own 24/7 WhatsApp Multi-Device bot on BotMD Studio.',
      totalTime: 'PT2M',
      supply: [
        {
          '@type': 'HowToSupply',
          name: 'WhatsApp Account & Phone Number'
        }
      ],
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Create Your Studio Account & @Username',
          text: 'Choose a unique @username handle (which becomes your public botmd.site/@username pairing page), enter your email and password, and continue.'
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Set Your Bot Name & Owner Name',
          text: 'Enter the display Bot Name and Owner Name that appear in your bot menus, pairing page, and WhatsApp status cards.'
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Add Your Owner WhatsApp Number',
          text: 'Enter your WhatsApp phone number with country code so your hosted bot grants you full owner command permissions.'
        },
        {
          '@type': 'HowToStep',
          position: 4,
          name: 'Upload Custom Bot Menu Picture',
          text: 'Upload your custom bot logo or menu banner artwork (or skip to use the default theme) for WhatsApp .menu responses.'
        },
        {
          '@type': 'HowToStep',
          position: 5,
          name: 'Connect WhatsApp Channel & Publish Live',
          text: 'Add your WhatsApp Channel invite link for the View Channel button and publish your own live pairing site and Manage Studio panel.'
        }
      ]
    },
    {
      '@type': 'FAQPage',
      '@id': `${PAGE_URL}#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: 'How can I create my own WhatsApp bot for free?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Go to https://www.botmd.site/create, pick a @username, sign up, enter your bot name, owner number, optional menu image, and WhatsApp channel link. Within 2 minutes your custom bot site goes live for free.'
          }
        },
        {
          '@type': 'Question',
          name: 'Do I need coding, Termux, or a VPS to create my own bot?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'No coding, Termux, Heroku, or VPS server is required. BotMD Hosted Bot Studio handles cloud hosting, multi-device WebSockets, and 24/7 uptime automatically.'
          }
        },
        {
          '@type': 'Question',
          name: 'What do I get after publishing my own bot on BotMD?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'You get your own public pairing URL (botmd.site/your-username) where anyone can pair via 8-digit code, plus a private Admin Studio (/adminyour-username) to edit your bot name, image, and channel anytime.'
          }
        },
        {
          '@type': 'Question',
          name: 'How do I connect my WhatsApp number to my newly created bot?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Open your newly created public pair site URL, enter your WhatsApp number with country code, copy the 8-digit pairing code, and paste it in WhatsApp -> Linked Devices -> Link with phone number instead.'
          }
        },
        {
          '@type': 'Question',
          name: 'Can I customize my bot name, menu photo, and WhatsApp channel link later?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Log in anytime on https://www.botmd.site/create or visit your /admin<username> Manage Studio to update your bot name, owner name, owner number, menu artwork, and WhatsApp channel link.'
          }
        }
      ]
    }
  ]
};

export default function CreateLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(CREATE_JSON_LD).replace(/</g, '\\u003c')
        }}
      />
      {children}
    </>
  );
}
