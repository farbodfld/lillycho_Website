import type { MetadataRoute } from 'next'
import { site } from '@/data/site'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.nameFa,
    short_name: site.nameFa,
    lang: 'fa',
    dir: 'rtl',
    start_url: '/',
    display: 'browser',
    background_color: '#F6EFFA',
    theme_color: '#2A1240',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
