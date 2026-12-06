import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ik.imagekit.io'
      }
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Proxy Main Bot & Referral APIs to mrsaqib.me backend seamlessly
        {
          source: '/api/bot-pair',
          destination: 'https://www.mrsaqib.me/api/pair'
        },
        {
          source: '/api/mini-pair',
          destination: 'https://www.mrsaqib.me/api/mini-pair'
        },
        {
          source: '/api/referral/:path*',
          destination: 'https://www.mrsaqib.me/api/referral/:path*'
        },
        // Support both sigmamini.vercel.app/adminmrsaqib AND sigmamini.vercel.app/admin/mrsaqib via static CSR shell
        {
          source: '/admin:username([a-zA-Z0-9_-]{3,24})',
          destination: '/admin-panel?u=:username'
        },
        {
          source: '/admin/:username([a-zA-Z0-9_-]{3,24})',
          destination: '/admin-panel?u=:username'
        }
      ],
      afterFiles: [
        // Rewrite public creator slugs (e.g. /mrsaqib) to static CSR /bot shell without SSR Fluid Compute
        {
          source: '/:username([a-zA-Z0-9_-]{3,24})',
          destination: '/bot?u=:username'
        }
      ]
    };
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
        ]
      }
    ];
  }
};

export default nextConfig;
