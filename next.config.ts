import type { NextConfig } from 'next'
import { assertAppEnv, isDemo } from './lib/app-env'

// Read by every build, dev server and start, so this is where a wrong pair stops.
assertAppEnv()

/** The project's own Storage host, where product photos uploaded by the brand live. */
const storageOrigin = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : ''
const dev = process.env.NODE_ENV === 'development'

/**
 * What a page may load, and where it may send people.
 *
 * Everything comes from this site. The exceptions are the brand's own photos
 * and the eNamad seal, which is an image that has to come from eNamad. The
 * ZarinPal and Google addresses are for the redirects that follow a form.
 *
 * `'unsafe-inline'` for scripts is deliberate: Next.js puts each page's data in
 * inline scripts, and the alternative, a nonce, would force every page to be
 * rendered per request and end the prerendered storefront. What keeps injected
 * scripts out is that descriptions are sanitised when they are saved.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://trustseal.enamad.ir ${storageOrigin}`.trim(),
  "font-src 'self' data:",
  // Google: asked whether it can be reached before anybody is sent there.
  `connect-src 'self' https://accounts.google.com${dev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://payment.zarinpal.com https://sandbox.zarinpal.com https://accounts.google.com",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
]

// The demo shows the real shop's products and must not compete with it in Google.
// A header covers every response, whatever a page's own metadata says.
if (isDemo()) securityHeaders.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  headers: async () => [
    { source: '/:path*', headers: securityHeaders },
    // Pages that show stock, or days set in the panel. Next.js would let a
    // browser reuse its own old copy and refresh it afterwards, so a returning
    // visitor would see yesterday's facts first. They still come from the server's cache; the browser only has
    // to ask whether its copy is current.
    ...['/', '/products', '/category/:slug', '/product/:slug', '/course', '/custom-order', '/faq', '/terms', '/shipping'].map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
    })),
    // The film's frames are named after their content, so a copy never goes stale.
    { source: '/hero/:file(.+\\.(?:avif|webp))', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
  // Addresses of the shop's previous site. Products and categories: lib/old-addresses.ts.
  redirects: async () => [
    { source: encodeURI('/درباره-ما'), destination: '/about', permanent: true },
    { source: encodeURI('/تماس-با-ما'), destination: '/contact', permanent: true },
  ],
  // Receipts and photos go through Server Actions, whose default limit is 1 MB.
  // Vercel cuts requests off at 4.5 MB; lib/storage.ts allows files up to 4.
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
  // The test build must not overwrite the one a developer is using.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    formats: ['image/avif', 'image/webp'],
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
