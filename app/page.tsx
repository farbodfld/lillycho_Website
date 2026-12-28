import { getProductsByCategory } from '@/lib/catalog'
import { Hero } from '@/components/hero/Hero'
import { BrandStatement } from '@/components/home/BrandStatement'
import { CrystalGallery } from '@/components/home/CrystalGallery'
import { HowItsMade } from '@/components/home/HowItsMade'
import { ChocolateGrid } from '@/components/home/ChocolateGrid'
import { Marquee } from '@/components/home/Marquee'
import { Counters } from '@/components/home/Counters'
import { CourseBlock } from '@/components/home/CourseBlock'
import { CustomOrderInvite } from '@/components/home/CustomOrderInvite'
import { FaqSection } from '@/components/home/FaqSection'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

/**
 * The home page is one scroll-driven film, in movements.
 *
 * The entrance types are deliberately sequenced so no two neighbours share one:
 * unveil → (tint) → from-start → facet → (marquee) → (counters) → settle →
 * from-end → rise. That variety is the difference between choreography and one
 * effect on repeat.
 */
export default async function HomePage() {
  // The two client sections below cannot read the database themselves, so the
  // page fetches once and hands them what they need.
  const crystals = await getProductsByCategory('crystals')

  return (
    <>
      <Hero />
      <BrandStatement />
      <CrystalGallery crystals={crystals} />
      <HowItsMade />
      <ChocolateGrid />
      <Marquee />
      <Counters crystalFlavours={crystals.length} />
      <CourseBlock />
      <CustomOrderInvite />
      <FaqSection />
    </>
  )
}
