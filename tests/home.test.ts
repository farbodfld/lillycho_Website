import { readFile } from 'node:fs/promises'
import { afterAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { getBestSellers, getOccasions } from '@/lib/catalog'
import { db } from '@/lib/db'
import { choose, firstChoice, isAvailable, variantFor } from '@/lib/options'
import { treatPhoto } from '@/lib/product-photo'
import { found, searchIndex } from '@/lib/search'
import { cleanUp, makeProduct } from './fixtures'

afterAll(cleanUp)

describe('search', () => {
  const index = searchIndex('پک کریستال رنگین‌کمان', 'ترکیبی از ۷ طعم؛ وزن حدوداً ۲۳۵ گرم')

  it.each([
    ['a half-space', 'رنگین‌کمان'],
    ['a space', 'رنگین کمان'],
    ['neither', 'رنگینکمان'],
    ['Arabic letters', 'كريستال'],
    ['Persian digits', '۲۳۵'],
    ['Latin digits', '235'],
    ['Arabic digits', '٢٣٥'],
    ['the start of a word', 'کریس'],
    ['words in another order', 'طعم پک'],
    ['nothing', '  '],
  ])('finds it with %s', (_, query) => expect(found(index, query)).toBe(true))

  it('does not find what is not there', () => {
    expect(found(index, 'پک شکلات')).toBe(false)
  })

  it('finds a name written with a space by the joined form', () => {
    expect(found(searchIndex('کلاستر رنگین کمانی', ''), 'رنگین‌کمانی')).toBe(true)
  })
})

describe('choosing options', () => {
  const groups = [
    { label: 'سایز', values: ['کوچک', 'بزرگ'] },
    { label: 'نوع', values: ['تلخ', 'شیری'] },
  ]
  const variant = (size: string, kind: string, priceToman: number, stock: number) => ({
    id: `${size}-${kind}`, options: { سایز: size, نوع: kind }, priceToman, stock, isDefault: false,
  })
  const variants = [
    variant('کوچک', 'تلخ', 100, 0),
    variant('کوچک', 'شیری', 110, 3),
    variant('بزرگ', 'تلخ', 200, 2),
    variant('بزرگ', 'شیری', 210, 0),
  ]

  it('starts with the cheapest one that can be had', () => {
    expect(firstChoice(variants)).toEqual({ سایز: 'کوچک', نوع: 'شیری' })
  })
  it('never leaves the buyer on a sold-out combination', () => {
    const next = choose(variants, groups, firstChoice(variants), 'سایز', 'بزرگ')
    expect(variantFor(variants, next)?.id).toBe('بزرگ-تلخ')
  })
  it('knows what cannot be had', () => {
    const choice = { سایز: 'بزرگ', نوع: 'تلخ' }
    expect(isAvailable(variants, groups, choice, 'نوع', 'شیری')).toBe(false)
    expect(isAvailable(variants, groups, choice, 'سایز', 'کوچک')).toBe(true)
  })
})

describe('the home page', () => {
  it('leaves out sold-out and hidden products', async () => {
    const [sold, hidden, fine] = await Promise.all([
      makeProduct({ stock: 0 }), makeProduct({ stock: 5 }), makeProduct({ stock: 5 }),
    ])
    await db.product.update({ where: { id: hidden.productId }, data: { isActive: false } })
    for (const { productId, slug } of [sold, hidden, fine]) {
      await db.product.update({ where: { id: productId }, data: { bestSellerRank: 900 } })
      await db.occasion.create({ data: { nameFa: `مناسبت ${slug}`, productId } })
    }
    const slugs = (await getBestSellers()).map((product) => product.slug)
    expect(slugs).toContain(fine.slug)
    expect(slugs).not.toContain(sold.slug)
    expect(slugs).not.toContain(hidden.slug)
    const gifts = (await getOccasions()).map(({ product }) => product.slug)
    expect(gifts).toContain(fine.slug)
    expect(gifts).not.toContain(sold.slug)
    expect(gifts).not.toContain(hidden.slug)
  })
})

describe('preparing a photo', () => {
  it('puts the product on white, filling the square', async () => {
    const treated = await treatPhoto(await readFile('public/products/crystal-mango/01.webp'))
    const { data, info } = await sharp(treated!).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    expect(info.width).toBe(info.height)
    let left = info.width
    let right = 0
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 3 + 2] > 200) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
      }
    }
    expect((right - left) / info.width).toBeGreaterThan(0.8)
    for (const corner of [0, info.width - 1, info.width * (info.height - 1)]) expect(data[corner * 3]).toBeGreaterThan(250)
  })
  it('leaves a poster alone', async () => {
    expect(await treatPhoto(await readFile('public/products/edible-crystal-course/01.webp'))).toBeNull()
  })
})
