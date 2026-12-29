import Image from 'next/image'
import Link from 'next/link'
import { TILES, type JewelName, type Product } from '@/lib/catalog-types'

/**
 * Where to start. Each tile borrows the photo of one product; when that one is
 * gone, the first of its category with a prepared photo stands in.
 */
const TILE_LIST: { labelFa: string; href: string; category: string; only?: string; slug: string; accent: JewelName }[] = [
  { labelFa: 'شکلات‌ها', href: '/category/chocolates', category: 'chocolates', slug: 'bonbon-box', accent: 'cocoa' },
  { labelFa: 'کریستال‌ها', href: '/category/crystals', category: 'crystals', slug: 'rainbow-crystal-cluster', accent: 'tangerine' },
  { labelFa: 'هدیه‌ها', href: '#gifts', category: 'chocolates', slug: 'chocolate-heart', accent: 'grape' },
  { labelFa: 'دوره آنلاین', href: '/course', category: 'crystals', only: 'courses', slug: 'crystal-green-apple', accent: 'teal' },
]

export function CategoryTiles({ products, gifts }: { products: Product[]; gifts: boolean }) {
  /** A hidden or empty category has no page to lead to. */
  const has = (category: string) => products.some((product) => product.category === category)
  return (
    <nav aria-label="دسته‌بندی‌ها" className="wrap mt-6 lg:mt-8">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4.5">
        {TILE_LIST.filter((tile) => (tile.href === '#gifts' ? gifts : has(tile.only ?? tile.category))).map((tile) => {
          const photos = products
            .filter((product) => product.category === tile.category)
            .sort((a, b) => Number(b.slug === tile.slug) - Number(a.slug === tile.slug))
            .map((product) => product.photos[0])
          const photo = photos.find((candidate) => candidate?.onTile)
          return (
            <li key={tile.href}>
              <Link
                href={tile.href}
                className="relative block h-37.5 overflow-hidden rounded-tile transition-transform duration-300 ease-out hover:-translate-y-0.5 lg:h-52.5 lg:rounded-card"
                style={{ backgroundColor: TILES[tile.accent] }}
              >
                {photo && (
                  <Image
                    src={photo.url}
                    alt=""
                    width={190}
                    height={190}
                    className="absolute -end-2 -bottom-2.5 size-31 mix-blend-multiply lg:size-47.5"
                  />
                )}
                <span className="absolute start-4 top-3 font-display text-lg text-plum lg:start-6 lg:top-4.5 lg:text-[1.5625rem]">
                  {tile.labelFa}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
