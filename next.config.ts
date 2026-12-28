import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The test build must not overwrite the one a developer is using.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    formats: ['image/webp'],
    deviceSizes: [390, 640, 828, 1080, 1200, 1920],
    /*
      The imported catalogue lives in public/, but anything the brand uploads
      from the admin panel goes to Supabase Storage. Only that one bucket host
      is allowed — a wildcard here would let any URL in the database become an
      image request paid for by our own optimiser.
    */
    remotePatterns: process.env.SUPABASE_URL
      ? [
          {
            protocol: 'https' as const,
            hostname: new URL(process.env.SUPABASE_URL).hostname,
            pathname: '/storage/v1/object/public/**',
          },
        ]
      : [],
  },
}

export default nextConfig
