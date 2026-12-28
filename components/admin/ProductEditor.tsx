'use client'

import Image from 'next/image'
import { useActionState } from 'react'
import {
  addProductImageAction,
  deleteProductImageAction,
  updateProductAction,
  updateVariantAction,
  type AdminActionState,
} from '@/app/actions/admin-products'
import { formatToman, toPersianDigits } from '@/lib/format'
import { Button } from '@/components/ui/Button'

/**
 * Editing one product.
 *
 * Each variant is its own small form. That is deliberate: the brand's commonest
 * job here is "set the stock on one size", and making that a single field they
 * save on its own means they can never accidentally overwrite the other eleven
 * rows while doing it.
 */

interface VariantView {
  id: string
  options: Record<string, string>
  priceToman: number
  stock: number
  isActive: boolean
}

export function ProductEditor({
  product,
  images,
  variants,
}: {
  product: {
    id: string
    slug: string
    nameFa: string
    descriptionHtml: string
    pieceCount: number | null
    isActive: boolean
    categoryNameFa: string
  }
  images: { id: string; url: string }[]
  variants: VariantView[]
}) {
  return (
    <div className="mt-8 space-y-12">
      <ProductFields product={product} />
      <ImageManager productId={product.id} images={images} />

      <section aria-labelledby="variants-heading">
        <h3 id="variants-heading" className="font-display text-lg text-cream">
          واریانت‌ها و موجودی
        </h3>
        <p className="mt-2 text-2xs text-lilac">
          {toPersianDigits(variants.length)} واریانت. هر کدوم جدا ذخیره می‌شه.
        </p>

        <ul className="mt-5 space-y-3">
          {variants.map((variant) => (
            <li key={variant.id}>
              <VariantRow variant={variant} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function ProductFields({ product }: { product: ProductEditorProduct }) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    updateProductAction,
    {},
  )

  return (
    <section aria-labelledby="fields-heading">
      <h3 id="fields-heading" className="font-display text-lg text-cream">
        مشخصات
      </h3>

      <form action={formAction} className="mt-5 max-w-2xl space-y-5">
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label htmlFor="nameFa" className="block text-sm text-mauve">
            نام محصول
          </label>
          <input
            id="nameFa"
            name="nameFa"
            defaultValue={product.nameFa}
            required
            className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="pieceCount" className="block text-sm text-mauve">
              تعداد در بسته
            </label>
            <input
              id="pieceCount"
              name="pieceCount"
              defaultValue={product.pieceCount ?? ''}
              inputMode="numeric"
              placeholder="اختیاری"
              className="mt-2 min-h-12 w-full border border-lilac/30 bg-transparent px-4 py-3 text-base text-cream"
            />
          </div>
          <div>
            <span className="block text-sm text-mauve">دسته</span>
            <p className="mt-2 flex min-h-12 items-center text-base text-lilac">
              {product.categoryNameFa}
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="descriptionHtml" className="block text-sm text-mauve">
            توضیحات
          </label>
          <textarea
            id="descriptionHtml"
            name="descriptionHtml"
            defaultValue={product.descriptionHtml}
            rows={10}
            dir="rtl"
            className="mt-2 w-full border border-lilac/30 bg-transparent px-4 py-3 font-mono text-xs leading-loose text-cream"
          />
          <p className="mt-1.5 text-2xs text-lilac">
            فقط تگ‌های ساده: p، strong، em، br، ul، ol، li.
          </p>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-mauve">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={product.isActive}
            className="size-5 accent-[var(--color-gold)]"
          />
          نمایش در فروشگاه
        </label>

        {state.error && (
          <p role="alert" className="text-2xs text-ruby">
            {state.error}
          </p>
        )}
        {state.ok && <p className="text-2xs text-leaf">{state.ok}</p>}

        <Button type="submit" loading={pending}>
          ذخیره مشخصات
        </Button>
      </form>
    </section>
  )
}

type ProductEditorProduct = Parameters<typeof ProductEditor>[0]['product']

function VariantRow({ variant }: { variant: VariantView }) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(
    updateVariantAction,
    {},
  )

  const label = Object.entries(variant.options)
    .map(([key, value]) => `${key}: ${value}`)
    .join('، ')

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-4 border border-lilac/20 p-4"
    >
      <input type="hidden" name="variantId" value={variant.id} />

      <div className="min-w-40 flex-1">
        <p className="text-sm text-cream">{label || 'تکی'}</p>
        <p className="mt-1 text-2xs text-lilac">فعلی: {formatToman(variant.priceToman)}</p>
      </div>

      <div className="w-36">
        <label
          htmlFor={`price-${variant.id}`}
          className="block text-2xs text-mauve"
        >
          قیمت (تومان)
        </label>
        <input
          id={`price-${variant.id}`}
          name="priceToman"
          defaultValue={variant.priceToman}
          inputMode="numeric"
          dir="ltr"
          className="mt-1 min-h-11 w-full border border-lilac/30 bg-transparent px-3 text-sm text-cream"
        />
      </div>

      <div className="w-24">
        <label htmlFor={`stock-${variant.id}`} className="block text-2xs text-mauve">
          موجودی
        </label>
        <input
          id={`stock-${variant.id}`}
          name="stock"
          defaultValue={variant.stock}
          inputMode="numeric"
          dir="ltr"
          className="mt-1 min-h-11 w-full border border-lilac/30 bg-transparent px-3 text-sm text-cream"
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-2xs text-mauve">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={variant.isActive}
          className="size-4 accent-[var(--color-gold)]"
        />
        فعال
      </label>

      <Button type="submit" loading={pending}>
        ذخیره
      </Button>

      {state.error && (
        <p role="alert" className="w-full text-2xs text-ruby">
          {state.error}
        </p>
      )}
      {state.ok && <p className="w-full text-2xs text-leaf">{state.ok}</p>}
    </form>
  )
}

function ImageManager({
  productId,
  images,
}: {
  productId: string
  images: { id: string; url: string }[]
}) {
  const [addState, addAction, adding] = useActionState<AdminActionState, FormData>(
    addProductImageAction,
    {},
  )
  const [removeState, removeAction] = useActionState<AdminActionState, FormData>(
    deleteProductImageAction,
    {},
  )

  return (
    <section aria-labelledby="images-heading">
      <h3 id="images-heading" className="font-display text-lg text-cream">
        عکس‌ها
      </h3>

      {images.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-4">
          {images.map((image) => (
            <li key={image.id}>
              <div className="relative size-28 overflow-hidden bg-cream">
                <Image
                  src={image.url}
                  alt=""
                  fill
                  sizes="112px"
                  className="object-contain p-1 mix-blend-multiply"
                />
              </div>
              <form action={removeAction}>
                <input type="hidden" name="imageId" value={image.id} />
                <button
                  type="submit"
                  className="mt-1 inline-flex min-h-11 min-w-11 items-center text-2xs text-lilac underline underline-offset-4 hover:text-ruby"
                >
                  حذف
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {removeState.error && (
        <p role="alert" className="mt-2 text-2xs text-ruby">
          {removeState.error}
        </p>
      )}

      <form action={addAction} className="mt-6 max-w-md">
        <input type="hidden" name="productId" value={productId} />
        <label htmlFor="image" className="block text-sm text-mauve">
          افزودن عکس
        </label>
        <input
          id="image"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          required
          className="mt-2 block min-h-12 w-full border border-lilac/30 px-4 py-3 text-sm text-mauve file:me-4 file:min-h-9 file:border-0 file:bg-lilac/15 file:px-4 file:text-sm file:text-cream"
        />

        {addState.error && (
          <p role="alert" className="mt-2 text-2xs text-ruby">
            {addState.error}
          </p>
        )}
        {addState.ok && <p className="mt-2 text-2xs text-leaf">{addState.ok}</p>}

        <Button type="submit" loading={adding} className="mt-4">
          آپلود
        </Button>
      </form>
    </section>
  )
}
