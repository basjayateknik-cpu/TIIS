import type { NextConfig } from 'next';

const internalApiUrl = (process.env.TIIS_INTERNAL_API_URL || 'http://127.0.0.1:8010').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${internalApiUrl}/api/:path*`,
      },
      {
        source: '/favicon.ico',
        destination: '/tiis-icon.svg',
      },
    ];
  },
};

export default nextConfig;
