'use client'

import Image from 'next/image'
import { useRef, useState } from 'react'
import type { Product } from '@/lib/catalog-types'
import { toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ProductImage } from '@/components/ProductImage'

/**
 * A product's photos: swiped sideways with the browser's own scrolling, chosen
 * from thumbnails on a large screen, and opened full screen by a tap.
 */
export function Gallery({ product }: { product: Product }) {
  const row = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const count = Math.max(product.photos.length, 1)
  const slides = Array.from({ length: count }, (_, i) => i)

  const slideTo = (index: number) => {
    const slide = row.current?.children[index]
    slide?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'smooth' })
  }

  return (
    <div className="relative -mx-4 lg:mx-0">
      <div
        ref={row}
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) =>
          // Right to left, the browser counts down from zero.
          setShown(Math.round(Math.abs(scrollLeft) / clientWidth))
        }
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] lg:rounded-card"
      >
        {slides.map((index) => {
          const photo = (
            <ProductImage
              product={product}
              index={index}
              priority={index === 0}
              sizes="(max-width: 1024px) 100vw, 610px"
              className="h-[min(27rem,110vw)] rounded-none lg:aspect-square lg:h-auto lg:rounded-none"
            />
          )
          return product.photos[index] ? (
            <button
              key={index}
              type="button"
              aria-haspopup="dialog"
              aria-label={`بزرگ کردن عکس ${toPersianDigits(index + 1)} از ${toPersianDigits(count)}`}
              onClick={() => {
                setShown(index)
                setZoomed(true)
              }}
              className="w-full shrink-0 cursor-zoom-in snap-start focus-visible:-outline-offset-4"
            >
              {photo}
            </button>
          ) : (
            <div key={index} className="w-full shrink-0">
              {photo}
            </div>
          )
        })}
      </div>

      {count > 1 && (
        <>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center gap-1.75 lg:hidden">
            {slides.map((index) => (
              <span
                key={index}
                className={cn('h-2 rounded-full transition-[width] duration-200', index === shown ? 'w-6 bg-violet' : 'w-2 bg-[#b98fc4]')}
              />
            ))}
          </div>
          <ul aria-label="عکس‌های محصول" className="mt-4 hidden flex-wrap gap-3 lg:flex">
            {product.photos.map((photo, index) => (
              <li key={photo.url}>
                <button
                  type="button"
                  onClick={() => slideTo(index)}
                  aria-current={index === shown ? 'true' : undefined}
                  aria-label={`عکس ${toPersianDigits(index + 1)}`}
                  className={cn(
                    'relative block size-18 overflow-hidden rounded-2xl border-2 bg-surface transition-colors',
                    index === shown ? 'border-violet' : 'border-line hover:border-edge',
                  )}
                >
                  <Image src={photo.url} alt="" fill sizes="72px" className={photo.onTile ? 'object-contain' : 'object-cover'} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {zoomed && (
        <Zoom
          product={product}
          index={Math.min(shown, count - 1)}
          onIndex={(index) => {
            setShown(index)
            row.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' })
          }}
          onClose={() => setZoomed(false)}
        />
      )}
    </div>
  )
}

const ROUND = 'grid size-12 place-items-center rounded-full bg-plum text-white transition-colors hover:bg-violet focus-visible:outline-plum'

/** One photo, as large as the screen. A tap brings it closer; then it scrolls. */
function Zoom({
  product,
  index,
  onIndex,
  onClose,
}: {
  product: Product
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const [close, setClose] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const count = product.photos.length

  const move = (step: number) => {
    setClose(false)
    onIndex((index + step + count) % count)
  }

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    // What was tapped stays in the middle. A key press has no place: the centre.
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.detail ? (event.clientX - box.left) / box.width : 0.5
    const y = event.detail ? (event.clientY - box.top) / box.height : 0.5
    const next = !close
    setClose(next)
    requestAnimationFrame(() => {
      const view = frame.current
      if (!view || !next) return
      const extra = view.scrollWidth - view.clientWidth
      view.scrollTo({
        left: x * view.scrollWidth - view.clientWidth / 2 - extra,
        top: y * view.scrollHeight - view.clientHeight / 2,
      })
    })
  }

  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label={`عکس ${product.nameFa}`}
      onClose={onClose}
      onKeyDown={(event) => {
        // The next photo is on the left, as in the rest of the page.
        if (count > 1 && !close && event.key === 'ArrowLeft') move(1)
        if (count > 1 && !close && event.key === 'ArrowRight') move(-1)
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-page p-0"
    >
      <div ref={frame} className="size-full overflow-auto overscroll-contain">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={close}
          aria-label="نزدیک‌تر"
          className={cn('block', close ? 'h-[250%] w-[250%] cursor-zoom-out' : 'size-full cursor-zoom-in')}
        >
          <ProductImage
            product={product}
            index={index}
            sizes={close ? '250vw' : '100vw'}
            className="size-full rounded-none lg:rounded-none"
            imageClassName="object-contain"
          />
        </button>
      </div>

      <button type="button" onClick={onClose} aria-label="بستن" className={cn(ROUND, 'fixed end-3 top-3')}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {count > 1 && (
        <div className="fixed inset-x-0 bottom-4 flex items-center justify-center gap-4">
          <button type="button" onClick={() => move(-1)} aria-label="عکس قبلی" className={ROUND}>
            <Arrow d="m9 5 7 7-7 7" />
          </button>
          <span role="status" className="rounded-full bg-plum px-3.5 py-1 text-sm text-white">
            {toPersianDigits(index + 1)} از {toPersianDigits(count)}
          </span>
          <button type="button" onClick={() => move(1)} aria-label="عکس بعدی" className={ROUND}>
            <Arrow d="m15 5-7 7 7 7" />
          </button>
        </div>
      )}
    </dialog>
  )
}

const Arrow = ({ d }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)
