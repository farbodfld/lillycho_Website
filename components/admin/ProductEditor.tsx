'use client'

import Image from 'next/image'
import { useActionState, useRef, useState } from 'react'
import {
  addProductImageAction,
  choosePhotoAction,
  deleteProductImageAction,
  previewPhotoAction,
  updateProductAction,
  updateVariantAction,
  type AdminActionState,
} from '@/app/actions/admin-products'
import { TILES, type JewelName } from '@/lib/catalog-types'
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

type FactName = 'sizeFa' | 'ingredientsFa' | 'allergensFa' | 'storageFa'

const FACTS: { name: FactName; label: string; placeholder: string }[] = [
  { name: 'sizeFa', label: 'اندازه و وزن', placeholder: 'مثلاً: کوچک: ۲۵۰ گرم' },
  { name: 'ingredientsFa', label: 'مواد تشکیل‌دهنده', placeholder: 'فقط چیزی که مطمئنی' },
  { name: 'allergensFa', label: 'آلرژی‌زاها', placeholder: 'مثلاً مغزها، شیر، سویا' },
  { name: 'storageFa', label: 'نگهداری', placeholder: 'کجا و چطور نگهش دارن' },
]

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
    facts: Record<FactName, string | null>
    pieceCount: number | null
    accent: JewelName
    isActive: boolean
    categoryNameFa: string
  }
  images: PhotoView[]
  variants: VariantView[]
}) {
  return (
    <div className="mt-8 space-y-12">
      <ProductFields product={product} />
      <ImageManager productId={product.id} accent={product.accent} images={images} />

      <section aria-labelledby="variants-heading">
        <h3 id="variants-heading" className="font-display text-lg text-strong">
          واریانت‌ها و موجودی
        </h3>
        <p className="mt-2 text-2xs text-soft">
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
      <h3 id="fields-heading" className="font-display text-lg text-strong">
        مشخصات
      </h3>

      <form action={formAction} className="mt-5 max-w-2xl space-y-5">
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label htmlFor="nameFa" className="block text-sm text-body">
            نام محصول
          </label>
          <input
            id="nameFa"
            name="nameFa"
            defaultValue={product.nameFa}
            required
            className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="pieceCount" className="block text-sm text-body">
              تعداد در بسته
            </label>
            <input
              id="pieceCount"
              name="pieceCount"
              defaultValue={product.pieceCount ?? ''}
              inputMode="numeric"
              placeholder="اختیاری"
              className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
            />
          </div>
          <div>
            <span className="block text-sm text-body">دسته</span>
            <p className="mt-2 flex min-h-12 items-center text-base text-soft">
              {product.categoryNameFa}
            </p>
          </div>
        </div>

        <fieldset>
          <legend className="text-sm text-body">رنگ پس‌زمینه‌ی عکس</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(TILES).map(([name, colour], index) => (
              <label
                key={name}
                className="grid size-11 cursor-pointer place-items-center rounded-full border-2 border-line has-checked:border-violet has-focus-visible:outline-3 has-focus-visible:outline-violet"
                style={{ backgroundColor: colour }}
              >
                <input type="radio" name="accent" value={name} defaultChecked={product.accent === name} className="size-4 accent-violet" aria-label={`رنگ ${toPersianDigits(index + 1)}`} />
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="descriptionHtml" className="block text-sm text-body">
            توضیحات
          </label>
          <textarea
            id="descriptionHtml"
            name="descriptionHtml"
            defaultValue={product.descriptionHtml}
            rows={10}
            dir="rtl"
            className="mt-2 w-full border border-edge bg-surface px-4 py-3 font-mono text-xs leading-loose text-strong"
          />
          <p className="mt-1.5 text-2xs text-soft">
            فقط تگ‌های ساده: p، strong، em، br، ul، ol، li.
          </p>
        </div>

        <fieldset className="space-y-5">
          <legend className="text-sm font-semibold text-strong">بخش‌های صفحه‌ی محصول</legend>
          <p className="text-2xs text-soft">هر کدوم که خالی باشه توی سایت نشون داده نمی‌شه. هر خط جدا نوشته می‌شه.</p>
          {FACTS.map(({ name, label, placeholder }) => (
            <div key={name}>
              <label htmlFor={name} className="block text-sm text-body">
                {label}
              </label>
              <textarea
                id={name}
                name={name}
                defaultValue={product.facts[name] ?? ''}
                rows={3}
                maxLength={2000}
                placeholder={placeholder}
                className="mt-2 w-full border border-edge bg-surface px-4 py-3 text-sm leading-loose text-strong placeholder:text-soft"
              />
            </div>
          ))}
        </fieldset>

        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-body">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={product.isActive}
            className="size-5 accent-violet"
          />
          نمایش در فروشگاه
        </label>

        {state.error && (
          <p role="alert" className="text-2xs text-danger">
            {state.error}
          </p>
        )}
        {state.ok && <p className="text-2xs text-ok">{state.ok}</p>}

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
      className="flex flex-wrap items-end gap-4 rounded-2xl border border-line p-4"
    >
      <input type="hidden" name="variantId" value={variant.id} />

      <div className="min-w-40 flex-1">
        <p className="text-sm text-strong">{label || 'تکی'}</p>
        <p className="mt-1 text-2xs text-soft">فعلی: {formatToman(variant.priceToman)}</p>
      </div>

      <div className="w-36">
        <label
          htmlFor={`price-${variant.id}`}
          className="block text-2xs text-body"
        >
          قیمت (تومان)
        </label>
        <input
          id={`price-${variant.id}`}
          name="priceToman"
          defaultValue={variant.priceToman}
          inputMode="numeric"
          dir="ltr"
          className="mt-1 min-h-11 w-full border border-edge bg-surface px-3 text-sm text-strong"
        />
      </div>

      <div className="w-24">
        <label htmlFor={`stock-${variant.id}`} className="block text-2xs text-body">
          موجودی
        </label>
        <input
          id={`stock-${variant.id}`}
          name="stock"
          defaultValue={variant.stock}
          inputMode="numeric"
          dir="ltr"
          className="mt-1 min-h-11 w-full border border-edge bg-surface px-3 text-sm text-strong"
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-2xs text-body">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={variant.isActive}
          className="size-4 accent-violet"
        />
        فعال
      </label>

      <Button type="submit" loading={pending}>
        ذخیره
      </Button>

      {state.error && (
        <p role="alert" className="w-full text-2xs text-danger">
          {state.error}
        </p>
      )}
      {state.ok && <p className="w-full text-2xs text-ok">{state.ok}</p>}
    </form>
  )
}

interface PhotoView {
  id: string
  url: string
  tileUrl: string | null
  useOriginal: boolean
}

function ImageManager({ productId, accent, images }: { productId: string; accent: JewelName; images: PhotoView[] }) {
  const [state, remove] = useActionState<AdminActionState, FormData>(deleteProductImageAction, {})
  const [chosen, choose] = useActionState<AdminActionState, FormData>(choosePhotoAction, {})
  const error = state.error ?? chosen.error

  return (
    <section aria-labelledby="images-heading">
      <h3 id="images-heading" className="font-display text-lg text-strong">
        عکس‌ها
      </h3>

      {images.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-4">
          {images.map((image) => {
            const onTile = Boolean(image.tileUrl) && !image.useOriginal
            return (
              <li key={image.id} className="w-32">
                <div className="relative size-32 overflow-hidden rounded-2xl" style={{ backgroundColor: TILES[accent] }}>
                  <Image
                    src={onTile ? image.tileUrl! : image.url}
                    alt=""
                    fill
                    sizes="128px"
                    className={onTile ? 'object-contain mix-blend-multiply' : 'object-cover'}
                  />
                </div>
                {image.tileUrl && (
                  <form action={choose}>
                    <input type="hidden" name="imageId" value={image.id} />
                    <input type="hidden" name="useOriginal" value={onTile ? 'yes' : 'no'} />
                    <button type="submit" className={PHOTO_LINK}>
                      {onTile ? 'نمایش عکس اصلی' : 'نمایش عکس آماده‌شده'}
                    </button>
                  </form>
                )}
                <form action={remove}>
                  <input type="hidden" name="imageId" value={image.id} />
                  <button type="submit" className={`${PHOTO_LINK} hover:text-danger`}>
                    حذف
                  </button>
                </form>
              </li>
            )
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-2xs text-danger">
          {error}
        </p>
      )}

      <PhotoUpload key={images.length} productId={productId} accent={accent} />
    </section>
  )
}

const PHOTO_LINK = 'inline-flex min-h-11 min-w-11 items-center text-start text-2xs text-soft underline underline-offset-4 hover:text-strong'

/** Shows the photo both ways before it is uploaded, and keeps the one chosen. */
function PhotoUpload({ productId, accent }: { productId: string; accent: JewelName }) {
  const [state, add, adding] = useActionState<AdminActionState, FormData>(addProductImageAction, {})
  const [original, setOriginal] = useState<string | null>(null)
  const [tile, setTile] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const latest = useRef(0)

  const show = async (file: File | undefined) => {
    const turn = ++latest.current
    setTile(null)
    setOriginal(file ? URL.createObjectURL(file) : null)
    if (!file) return
    setPreparing(true)
    const data = new FormData()
    data.set('image', file)
    const preview = await previewPhotoAction(data).catch(() => ({ tile: null }))
    if (turn !== latest.current) return
    setTile(preview.tile)
    setPreparing(false)
  }

  return (
    <form action={add} className="mt-6 max-w-md">
      <input type="hidden" name="productId" value={productId} />
      <label htmlFor="image" className="block text-sm font-semibold text-strong">
        افزودن عکس
      </label>
      <input
        id="image"
        name="image"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        required
        onChange={(event) => void show(event.target.files?.[0])}
        className="mt-2 block min-h-12 w-full border border-edge bg-surface px-4 py-3 text-sm file:me-4 file:min-h-9 file:rounded-full file:border-0 file:bg-line file:px-4 file:text-sm file:text-strong"
      />

      {original && (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-strong">توی سایت کدوم رو نشون بدیم؟</legend>
          <div className="mt-2 flex flex-wrap gap-4" key={tile ? 'both' : 'one'}>
            {tile && <PhotoChoice src={tile} label="آماده‌شده" value="no" accent={accent} checked />}
            <PhotoChoice src={original} label="عکس اصلی" value="yes" accent={accent} checked={!tile} />
          </div>
          <p role="status" className="mt-2 text-2xs text-soft">
            {preparing
              ? 'در حال آماده کردن عکس…'
              : tile
                ? 'پس‌زمینه‌ی عکس سفید و دورش بریده شده.'
                : 'پس‌زمینه‌ی این عکس روشن و ساده نیست، پس همون‌طور که هست نشون داده می‌شه.'}
          </p>
        </fieldset>
      )}

      {state.error && (
        <p role="alert" className="mt-2 text-2xs text-danger">
          {state.error}
        </p>
      )}
      {state.ok && <p className="mt-2 text-2xs text-ok">{state.ok}</p>}

      <Button type="submit" loading={adding} disabled={preparing} className="mt-4">
        آپلود
      </Button>
    </form>
  )
}

function PhotoChoice({ src, label, value, accent, checked }: { src: string; label: string; value: 'yes' | 'no'; accent: JewelName; checked: boolean }) {
  return (
    <label className="cursor-pointer text-sm">
      <span className="relative block size-36 overflow-hidden rounded-2xl" style={{ backgroundColor: TILES[accent] }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet, so there is nothing to optimise */}
        <img src={src} alt="" className={value === 'no' ? 'size-full object-contain mix-blend-multiply' : 'size-full object-cover'} />
      </span>
      <span className="flex min-h-11 items-center gap-2">
        <input type="radio" name="useOriginal" value={value} defaultChecked={checked} className="size-5 accent-violet" />
        {label}
      </span>
    </label>
  )
}
