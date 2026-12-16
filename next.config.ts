import type { NextConfig } from 'next';

const isStaticExport = process.env.NEXT_STATIC_EXPORT === 'true';

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: 'export' } : {}),
  images: isStaticExport
    ? { unoptimized: true }
    : {
        remotePatterns: [
          {
            protocol: 'https',
            hostname: 'ik.imagekit.io'
          }
        ]
      },
  ...(isStaticExport
    ? {}
    : {
        async rewrites() {
          return {
            beforeFiles: [
              {
                source: '/health',
                destination: '/api/health'
              },
              // Support both /adminmrsaqib AND /admin/mrsaqib via static CSR shell
              {
                source: '/admin:username([a-zA-Z0-9_-]{3,24})',
                destination: '/admin-panel?u=:username'
              },
              {
                source: '/admin/:username([a-zA-Z0-9_-]{3,24})',
                destination: '/admin-panel?u=:username'
              },
              {
                source: '/r/:username([a-zA-Z0-9_-]{3,24})',
                destination: '/r?u=:username'
              }
            ],
            afterFiles: [
              // Rewrite public creator slugs (e.g. /mrsaqib) to static CSR /bot shell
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
      })
};

export default nextConfig;
