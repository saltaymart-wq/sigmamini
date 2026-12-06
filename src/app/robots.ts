import type { MetadataRoute } from 'next';

const SITE_URL = 'https://www.botmd.site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/mini', '/create', '/referral', '/giveaway', '/press'],
        disallow: ['/api/', '/admin', '/admin-panel', '/mradmin', '/login']
      }
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL
  };
}
