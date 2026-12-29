'use client'

import Image from 'next/image'
import { startTransition, useActionState, useRef, useState } from 'react'
import {
  addProductImageAction,
  choosePhotoAction,
  deleteProductImageAction,
  previewPhotoAction,
  updateProductAction,
  updateVariantAction,
  type AdminActionState,
} from '@/app/actions/admin-products'
import {
  addVariantAction,
  deleteOptionGroupAction,
  deleteProductAction,
  deleteVariantAction,
  duplicateProductAction,
  movePhotoAction,
  moveVariantAction,
  renameVariantAction,
  saveOptionGroupAction,
} from '@/app/actions/admin-catalog'
import { DeleteAction, MoveButtons, Outcome, RowAction } from '@/components/admin/parts'
import { CARD, CONTROL, LABEL, TEXT_LINK } from '@/components/admin/styles'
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

interface GroupView {
  id: string
  label: string
  values: string[]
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
  categories,
  images,
  groups,
  variants,
}: {
  product: {
    id: string
    slug: string
    nameFa: string
    descriptionHtml: string
    facts: Record<FactName, string | null>
    pieceCount: number | null
    /** Null for a course, which is bought once. */
    minQuantity: number | null
    accent: JewelName
    isActive: boolean
    categoryId: string
  }
  categories: { id: string; nameFa: string }[]
  images: PhotoView[]
  groups: GroupView[]
  variants: VariantView[]
}) {
  return (
    <div className="mt-6 space-y-12">
      <Variants productId={product.id} groups={groups} variants={variants} />
      <ImageManager productId={product.id} accent={product.accent} images={images} />
      <ProductFields product={product} categories={categories} />

      <section aria-labelledby="more-heading">
        <h3 id="more-heading" className="font-display text-lg text-strong">
          کپی و حذف
        </h3>
        <p className="mt-1 max-w-xl text-sm text-body">
          کپی پنهانه و موجودیش صفره. محصولی که سفارش داشته حذف نمی‌شه، فقط پنهان می‌شه.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-6">
          <RowAction action={duplicateProductAction} fields={{ id: product.id }}>
            ساختن یه کپی
          </RowAction>
          <DeleteAction
            action={deleteProductAction}
            fields={{ id: product.id }}
            label={`حذف ${product.nameFa}`}
            question={`«${product.nameFa}» با عکس‌ها و مدل‌هاش حذف بشه؟ اگه حذف بشه برنمی‌گرده.`}
          />
        </div>
      </section>
    </div>
  )
}

function ProductFields({ product, categories }: { product: ProductEditorProduct; categories: { id: string; nameFa: string }[] }) {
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
          {product.minQuantity !== null && (
            <div>
              <label htmlFor="minQuantity" className="block text-sm text-body">
                حداقل سفارش
              </label>
              <input
                id="minQuantity"
                name="minQuantity"
                defaultValue={product.minQuantity}
                inputMode="numeric"
                aria-describedby="minQuantity-hint"
                className="mt-2 min-h-12 w-full border border-edge bg-surface px-4 py-3 text-base text-strong"
              />
              <p id="minQuantity-hint" className="mt-1 text-2xs text-soft">
                کمتر از این تعداد رو نمی‌شه سفارش داد. مدل‌های مختلف با هم حساب می‌شن.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="categoryId" className="block text-sm text-body">
              دسته
            </label>
            <select id="categoryId" name="categoryId" defaultValue={product.categoryId} className="mt-2 min-h-12 w-full border border-edge bg-surface px-3 text-base text-strong">
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameFa}
                </option>
              ))}
            </select>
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
            className="mt-2 w-full border border-edge bg-surface px-4 py-3 text-base leading-loose text-strong"
          />
          <p className="mt-1.5 text-sm text-soft">
            فقط تگ‌های ساده: p، strong، em، br، ul، ol، li.
          </p>
        </div>

        <fieldset className="space-y-5">
          <legend className="text-sm font-semibold text-strong">بخش‌های صفحه‌ی محصول</legend>
          <p className="text-sm text-soft">هر کدوم که خالی باشه توی سایت نشون داده نمی‌شه. هر خط جدا نوشته می‌شه.</p>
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
                className="mt-2 w-full border border-edge bg-surface px-4 py-3 text-base leading-loose text-strong placeholder:text-soft"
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

        <Outcome state={state} />
        <Button type="submit" loading={pending}>
          ذخیره مشخصات
        </Button>
      </form>
    </section>
  )
}

type ProductEditorProduct = Parameters<typeof ProductEditor>[0]['product']

const nameOf = (options: Record<string, string>) => Object.values(options).join('، ')

function Variants({ productId, groups, variants }: { productId: string; groups: GroupView[]; variants: VariantView[] }) {
  /** What the form for a new variant starts from: a copied one, or nothing. */
  const [draft, setDraft] = useState<VariantView | 'empty' | null>(null)

  return (
    <section aria-labelledby="variants-heading">
      <h3 id="variants-heading" className="font-display text-lg text-strong">
        قیمت و موجودی
      </h3>
      <p className="mt-1 text-sm text-body">
        {toPersianDigits(variants.length)} مدل. هر کدوم جدا ذخیره می‌شه و مشتری هم به همین ترتیب می‌بینه.
      </p>

      <ul className="mt-4 grid gap-3 xl:grid-cols-2">
        {variants.map((variant, index) => (
          <li key={variant.id} className={CARD}>
            <VariantRow variant={variant} groups={groups} index={index} count={variants.length} onCopy={() => setDraft(variant)} />
          </li>
        ))}
      </ul>

      {draft ? (
        <NewVariant
          key={draft === 'empty' ? 'empty' : draft.id}
          productId={productId}
          groups={groups}
          from={draft === 'empty' ? undefined : draft}
          onClose={() => setDraft(null)}
        />
      ) : (
        groups.length > 0 && (
          <Button type="button" variant="secondary" className="mt-4" onClick={() => setDraft('empty')}>
            مدل تازه
          </Button>
        )
      )}
      <OptionGroups productId={productId} groups={groups} />
    </section>
  )
}

function OptionInputs({ groups, options, prefix }: { groups: GroupView[]; options?: Record<string, string>; prefix: string }) {
  return groups.map((group) => (
    <label key={group.id} className={LABEL}>
      {group.label}
      <input
        name={`option:${group.label}`}
        required
        maxLength={60}
        defaultValue={options?.[group.label]}
        list={`${prefix}-${group.id}`}
        className={`${CONTROL} font-normal`}
      />
      <datalist id={`${prefix}-${group.id}`}>
        {group.values.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
    </label>
  ))
}

function VariantRow({
  variant,
  groups,
  index,
  count,
  onCopy,
}: {
  variant: VariantView
  groups: GroupView[]
  index: number
  count: number
  onCopy: () => void
}) {
  const [state, formAction, pending] = useActionState<AdminActionState, FormData>(updateVariantAction, {})
  const [renamed, rename, renaming] = useActionState<AdminActionState, FormData>(renameVariantAction, {})
  const [editing, setEditing] = useState(false)
  const label = nameOf(Object.fromEntries(groups.map((group) => [group.label, variant.options[group.label] ?? '؟'])))

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-strong">{label || 'تنها مدل'}</p>
          <p className="text-sm text-body">{formatToman(variant.priceToman)}</p>
          {!variant.isActive && <p className="text-sm font-bold text-warn">پنهان</p>}
        </div>
        {count > 1 && <MoveButtons action={moveVariantAction} id={variant.id} label={label} index={index} count={count} />}
      </div>

      {/* A saved price or stock comes back from the server, so the fields start again from it. */}
      <form action={formAction} key={`${variant.priceToman}-${variant.stock}-${variant.isActive}`} className="mt-3 grid grid-cols-[1fr_6rem] gap-3">
        <input type="hidden" name="variantId" value={variant.id} />
        <input type="hidden" name="stockBefore" value={variant.stock} />
        <div>
          <label htmlFor={`price-${variant.id}`} className={LABEL}>
            قیمت (تومان)
          </label>
          <input id={`price-${variant.id}`} name="priceToman" defaultValue={variant.priceToman} required inputMode="numeric" dir="ltr" className={CONTROL} />
        </div>
        <div>
          <label htmlFor={`stock-${variant.id}`} className={LABEL}>
            موجودی
          </label>
          <input id={`stock-${variant.id}`} name="stock" defaultValue={variant.stock} required inputMode="numeric" dir="ltr" className={CONTROL} />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-strong">
          <input type="checkbox" name="isActive" defaultChecked={variant.isActive} className="size-5 accent-violet" />
          فعال
        </label>
        <Button type="submit" loading={pending}>
          ذخیره
        </Button>
        <div className="col-span-2 empty:hidden">
          <Outcome state={state} />
        </div>
      </form>

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5">
          <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)} aria-label={`تغییر اسم ${label}`} className={TEXT_LINK}>
            {editing ? 'بستن' : 'تغییر اسم'}
          </button>
          <button type="button" onClick={onCopy} aria-label={`کپی ${label}`} className={TEXT_LINK}>
            کپی
          </button>
          {count > 1 && (
            <DeleteAction
              action={deleteVariantAction}
              fields={{ id: variant.id }}
              label={`حذف ${label}`}
              question={`مدل «${label}» حذف بشه؟ اگه سفارش داشته باشه، فقط پنهان می‌شه.`}
            />
          )}
        </div>
      )}
      {editing && (
        <form action={rename} className="mt-2 grid gap-3 border-t border-line pt-3">
          <input type="hidden" name="id" value={variant.id} />
          <OptionInputs groups={groups} options={variant.options} prefix={variant.id} />
          <Button type="submit" variant="secondary" loading={renaming}>
            ذخیره‌ی اسم
          </Button>
          <Outcome state={renamed} />
        </form>
      )}
    </>
  )
}

function NewVariant({ productId, groups, from, onClose }: { productId: string; groups: GroupView[]; from?: VariantView; onClose: () => void }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(addVariantAction, {})

  return (
    <form
      // Sent by hand so that a refused form keeps what was typed.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => act(data))
      }}
      ref={(form) => form?.scrollIntoView({ block: 'nearest' })}
      className={`${CARD} mt-4 grid max-w-xl gap-3 border-edge`}
    >
      <h4 className="font-bold text-strong">{from ? `مدل تازه از روی ${nameOf(from.options)}` : 'مدل تازه'}</h4>
      <input type="hidden" name="productId" value={productId} />
      <OptionInputs groups={groups} options={from?.options} prefix="new" />
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <label className={LABEL}>
          قیمت (تومان)
          <input name="priceToman" required defaultValue={from?.priceToman} inputMode="numeric" dir="ltr" className={`${CONTROL} font-normal`} />
        </label>
        <label className={LABEL}>
          موجودی
          <input name="stock" required inputMode="numeric" dir="ltr" className={`${CONTROL} font-normal`} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          اضافه کردن مدل
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          بستن
        </Button>
      </div>
      <Outcome state={state} />
    </form>
  )
}

/** The choices themselves, such as «سایز». Rarely touched, so they are folded away. */
function OptionGroups({ productId, groups }: { productId: string; groups: GroupView[] }) {
  return (
    <details className="mt-4 max-w-xl">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
        انتخاب‌های مشتری{groups.length ? `: ${groups.map((group) => group.label).join('، ')}` : ' (مثلاً سایز)'}
      </summary>
      <ul className="mt-2 space-y-3">
        {groups.map((group) => (
          <li key={group.id} className={CARD}>
            <GroupForm productId={productId} group={group} />
            <DeleteAction
              action={deleteOptionGroupAction}
              fields={{ productId, groupId: group.id }}
              label={`حذف ${group.label}`}
              question={`انتخاب «${group.label}» از همه‌ی مدل‌ها برداشته بشه؟`}
            />
          </li>
        ))}
        <li className={CARD}>
          <GroupForm key={groups.length} productId={productId} />
        </li>
      </ul>
    </details>
  )
}

function GroupForm({ productId, group }: { productId: string; group?: GroupView }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(saveOptionGroupAction, {})
  return (
    <form action={act} className="grid gap-3">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="groupId" value={group?.id ?? ''} />
      <label className={LABEL}>
        {group ? 'اسم این انتخاب' : 'انتخاب تازه'}
        <input name="label" required maxLength={30} defaultValue={group?.label} placeholder="مثلاً سایز" className={`${CONTROL} font-normal`} />
      </label>
      {!group && (
        <label className={LABEL}>
          مدل‌های فعلی کدومن؟
          <input name="value" required maxLength={60} placeholder="مثلاً کوچک" className={`${CONTROL} font-normal`} />
        </label>
      )}
      <Button type="submit" variant="secondary" loading={pending}>
        {group ? 'ذخیره‌ی اسم' : 'اضافه کردن انتخاب'}
      </Button>
      <Outcome state={state} />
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
      <p className="mt-1 text-sm text-body">عکس اول همونیه که توی فهرست‌ها دیده می‌شه.</p>

      {images.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:flex sm:flex-wrap">
          {images.map((image, index) => {
            const onTile = Boolean(image.tileUrl) && !image.useOriginal
            return (
              <li key={image.id} className="sm:w-40">
                <div className="relative aspect-square overflow-hidden rounded-2xl" style={{ backgroundColor: TILES[accent] }}>
                  <Image
                    src={onTile ? image.tileUrl! : image.url}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 45vw, 160px"
                    className={onTile ? 'object-contain mix-blend-multiply' : 'object-cover'}
                  />
                </div>
                {images.length > 1 && (
                  <div className="mt-2">
                    <MoveButtons action={movePhotoAction} id={image.id} label={`عکس ${toPersianDigits(index + 1)}`} index={index} count={images.length} sideways />
                  </div>
                )}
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
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}

      <PhotoUpload key={images.length} productId={productId} accent={accent} />
    </section>
  )
}

const PHOTO_LINK = 'inline-flex min-h-11 min-w-11 items-center text-start text-sm text-soft underline underline-offset-4 hover:text-strong'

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
          <p role="status" className="mt-2 text-sm text-soft">
            {preparing
              ? 'در حال آماده کردن عکس…'
              : tile
                ? 'پس‌زمینه‌ی عکس سفید و دورش بریده شده.'
                : 'پس‌زمینه‌ی این عکس روشن و ساده نیست، پس همون‌طور که هست نشون داده می‌شه.'}
          </p>
        </fieldset>
      )}

      {state.error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.ok && <p className="mt-2 text-sm text-ok">{state.ok}</p>}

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
