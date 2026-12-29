import { describe, expect, it } from 'vitest'
import { compare, type OurProduct } from '../scripts/lib/catalog-diff'
import { readDays, readProduct, unquote, type SourceProduct } from '../scripts/lib/sazito'

const page = (other_props: object) => {
  const json = JSON.stringify({ entity_route: { other_props } })
  const literal = json.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/ل/g, '\\u0644')
  return `<p>ارسال ۴ الی ۵ روز کاری</p><script>window.__PRELOADED_STATE__ = JSON.parse('${literal}');</script>`
}
const raw = {
  name: ' خرس  شکلاتی ',
  enabled: true,
  images: [{ url: 'https://x/1.webp' }],
  product_categories: [{ name: 'شکلات ها' }],
  product_attributes: [{ name: 'description', value: "<p>it's \"ok\"\n</p>" }],
  product_variants: [
    { enabled: true, price: 200, stock_number: 0, is_stock_managed: false, sort_index: 2, product_attributes: [{ name: 'سایز', value: { value: 'بزرگ' } }] },
    { enabled: true, price: 100, stock_number: 3, is_stock_managed: true, sort_index: 1, product_attributes: [{ name: 'سایز', value: 'کوچک' }] },
    { enabled: false, price: 9, stock_number: 1, is_stock_managed: true, sort_index: 0, product_attributes: [] },
  ],
}

describe('reading a page of the live shop', () => {
  it('gets the name, the category and every variant on sale', () => {
    expect(readProduct(page(raw), 'bear')).toEqual({
      sourceSlug: 'bear',
      nameFa: 'خرس شکلاتی',
      categoriesFa: ['شکلات ها'],
      descriptionHtml: "<p>it's \"ok\"\n</p>",
      images: ['https://x/1.webp'],
      variants: [
        { options: { سایز: 'کوچک' }, priceToman: 100, stock: 3 },
        { options: { سایز: 'بزرگ' }, priceToman: 200, stock: null },
      ],
    })
    expect(readDays(page(raw))).toBe('۴ الی ۵ روز کاری')
  })
  it('knows a product that is off, and a page that is something else', () => {
    expect(readProduct(page({ ...raw, enabled: false }), 'bear')).toBeNull()
    expect(readProduct('<html></html>', 'bear')).toBeNull()
  })
  it('reads the text of a script without running it', () => {
    expect(unquote(String.raw`a\'b\\n\u0041\x42\n`)).toBe("a'b\\nAB\n")
  })
})

describe('comparing', () => {
  const theirs = (extra: Partial<SourceProduct> = {}): SourceProduct => ({
    sourceSlug: 'bear', nameFa: 'خرس', categoriesFa: ['شکلات ها'], descriptionHtml: '<p>متن</p>', images: [],
    variants: [{ options: { سایز: 'کوچک' }, priceToman: 100, stock: 3 }], ...extra,
  })
  const ours = (extra: Partial<OurProduct> = {}): OurProduct => ({
    id: 'p1', slug: 'bear', sourceSlug: 'bear', nameFa: 'خرس', descriptionHtml: '<b>متن</b>', isActive: true,
    category: { id: 'c1', nameFa: 'شکلات‌ها' },
    variants: [{ id: 'v1', options: { سایز: 'کوچک' }, priceToman: 100, stock: 3, isActive: true }], ...extra,
  })
  const categories = [{ id: 'c1', nameFa: 'شکلات‌ها' }]
  const kinds = (a: SourceProduct[], b: OurProduct[]) => compare(a, b, categories).map((change) => change.kind)

  it('finds nothing where only the spelling of a space differs', () => {
    expect(kinds([theirs()], [ours()])).toEqual([])
  })
  it('finds price, stock, name, category and text', () => {
    const changed = theirs({ nameFa: 'خرس نو', categoriesFa: ['انرژی بار'], descriptionHtml: 'دیگه', variants: [{ options: { سایز: 'کوچک' }, priceToman: 120, stock: 0 }] })
    const changes = compare([changed], [ours()], categories)
    expect(changes.map((change) => change.kind)).toEqual(['name', 'category', 'text', 'price', 'stock'])
    expect(changes[1]).toMatchObject({ to: 'انرژی بار', categoryId: null })
  })
  it('does not invent a number where the shop does not count', () => {
    const uncounted = (stock: number) =>
      compare([theirs({ variants: [{ options: { سایز: 'کوچک' }, priceToman: 100, stock: null }] })], [ours({ variants: [{ ...ours().variants[0], stock }] })], categories)
    expect(uncounted(7)).toEqual([])
    expect(uncounted(0)).toMatchObject([{ kind: 'stock', to: null }])
  })
  it('finds new and missing products and models, and leaves our own products alone', () => {
    const changes = compare(
      [theirs({ variants: [{ options: { سایز: 'بزرگ' }, priceToman: 200, stock: 1 }] }), theirs({ sourceSlug: 'bar', nameFa: 'بار' })],
      [ours(), ours({ id: 'p2', sourceSlug: 'old', nameFa: 'قدیمی' }), ours({ id: 'p3', sourceSlug: null }), ours({ id: 'p4', sourceSlug: 'off', isActive: false })],
      categories,
    )
    expect(changes).toMatchObject([
      { kind: 'variant', add: { priceToman: 200 } },
      { kind: 'variant', hide: 'v1' },
      { kind: 'new', product: 'بار', categoryId: 'c1' },
      { kind: 'gone', product: 'قدیمی' },
    ])
  })
})
