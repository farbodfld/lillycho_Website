import type { MetadataRoute } from 'next'
import { isDemo } from '@/lib/app-env'
import { absolute } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  // The demo says noindex on every page (next.config.ts). A robot has to be let
  // in to read that.
  if (isDemo()) return { rules: { userAgent: '*', allow: '/' } }
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/account', '/api/', '/cart', '/checkout', '/order/', '/mock-gateway/'] },
    sitemap: absolute('/sitemap.xml'),
  }
}
