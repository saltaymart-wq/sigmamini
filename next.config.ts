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
        // Support both minibot.site/adminmrsaqib AND minibot.site/admin/mrsaqib
        {
          source: '/admin:username([a-zA-Z0-9_-]{3,24})',
          destination: '/admin/:username'
        }
      ]
    };
  }
};

export default nextConfig;
