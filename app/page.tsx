import { getBestSellers, getOccasions, getProducts } from '@/lib/catalog'
import { getListHeading } from '@/lib/settings'
import { Hero } from '@/components/hero/Hero'
import { BestSellers } from '@/components/home/BestSellers'
import { CategoryTiles } from '@/components/home/CategoryTiles'
import { CourseBlock } from '@/components/home/CourseBlock'
import { CustomOrderInvite } from '@/components/home/CustomOrderInvite'
import { FaqSection } from '@/components/home/FaqSection'
import { Flavours } from '@/components/home/Flavours'
import { GiftPicker } from '@/components/home/GiftPicker'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export default async function HomePage() {
  const [products, best, heading, occasions] = await Promise.all([
    getProducts(),
    getBestSellers(),
    getListHeading(),
    getOccasions(),
  ])
  const course = products.find((product) => product.category === 'courses')

  return (
    <>
      <Hero productsHref={best.length ? '#best' : '/products'} />
      <CategoryTiles products={products} gifts={occasions.length > 0} />
      <BestSellers heading={heading} products={best} />
      <GiftPicker
        occasions={occasions.map(({ id, nameFa, lineFa, product }) => ({
          id,
          nameFa,
          lineFa,
          slug: product.slug,
          product: {
            nameFa: product.nameFa,
            accent: product.accent,
            inStock: product.inStock,
            photos: product.photos.slice(0, 1),
            priceToman: product.priceToman,
            priceMaxToman: product.priceMaxToman,
          },
        }))}
      />
      <Flavours products={products} />
      <div className="wrap mt-13 grid gap-4 lg:mt-22 lg:grid-cols-2 lg:gap-5">
        <CustomOrderInvite />
        {course && <CourseBlock course={course} />}
      </div>
      <FaqSection />
    </>
  )
}
