import Image from 'next/image'
import Link from 'next/link'
import { TILES, toCard, type Product } from '@/lib/catalog-types'
import { QuickAdd } from '@/components/product/QuickAdd'
import { StockAlertButton } from '@/components/product/StockAlertButton'

const PREFIX = 'کریستال '

/**
 * Every single flavour, side by side in its own colour. Most are between two
 * batches at any time, so the button is usually «خبرم کن».
 */
export function Flavours({ products }: { products: Product[] }) {
  const flavours = products
    .filter((product) => product.category === 'crystals' && product.nameFa.startsWith(PREFIX))
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
  if (!flavours.length) return null

  return (
    <section aria-labelledby="flavours-heading" className="later pt-12 lg:pt-22">
      <div className="wrap arrive">
        <div className="flex items-baseline justify-between gap-5">
          <h2 id="flavours-heading" className="section-title">
            هر طعم، یک رنگ
          </h2>
          <Link
            href="/category/crystals"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end font-bold text-brand underline underline-offset-4 hover:text-strong"
          >
            همه<span className="sr-only lg:not-sr-only">&nbsp;طعم‌ها</span>
          </Link>
        </div>
        <p className="mt-1.5">کریستال‌ها بچ‌به‌بچ ساخته می‌شن. طعمت نبود؟ بگو خبرت کنیم.</p>
      </div>
      <ul className="flavours mt-4.5 flex gap-3 overflow-x-auto pb-3 lg:mt-6.5 lg:gap-4.5">
        {flavours.map((product) => {
          const photo = product.photos[0]
          const name = product.nameFa.slice(PREFIX.length)
          return (
            <li
              key={product.slug}
              className="relative flex h-67 w-53 shrink-0 snap-start flex-col rounded-[1.5rem] p-4 text-plum lg:h-92.5 lg:w-[18.6875rem] lg:rounded-[1.75rem] lg:p-6"
              style={{ backgroundColor: TILES[product.accent] }}
            >
              <h3 className="font-display text-xl lg:text-[1.75rem]">
                <Link href={`/product/${product.slug}`} className="inline-flex min-h-11 min-w-11 items-center after:absolute after:inset-0">
                  {name}
                </Link>
              </h3>
              {photo && (
                <Image
                  src={photo.url}
                  alt=""
                  width={300}
                  height={300}
                  sizes="(max-width: 1024px) 180px, 250px"
                  className="h-34 w-full object-contain mix-blend-multiply lg:h-54.5"
                />
              )}
              {/* Above the link that covers the card. */}
              <div className="relative z-10 mt-auto self-start">
                {product.inStock ? (
                  <QuickAdd product={toCard(product)} />
                ) : (
                  product.variants?.[0] && <StockAlertButton variantId={product.variants[0].id} productNameFa={product.nameFa} inSheet />
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
