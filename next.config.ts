import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    // Every product image is downloaded into public/ by `npm run scrape`, so
    // nothing is fetched from a remote host at runtime.
    formats: ['image/webp'],
    deviceSizes: [390, 640, 828, 1080, 1200, 1920],
  },
}

export default nextConfig
