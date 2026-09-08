import type { Metadata } from 'next'
import { copy, site } from '@/data/site'
import { AboutStory } from '@/components/AboutStory'

export const metadata: Metadata = {
  title: 'درباره ما',
  description: copy.about[0],
}

export default function AboutPage() {
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <p className="font-latin text-sm tracking-widest text-gold">{site.nameLatin}</p>
        <h1 className="font-display mt-3 text-4xl leading-tight text-cream md:text-6xl">
          {copy.welcome}
        </h1>
      </div>
      <AboutStory />
    </div>
  )
}
