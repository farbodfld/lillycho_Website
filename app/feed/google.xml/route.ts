import { site } from '@/data/site'
import { getProducts } from '@/lib/catalog'
import { absolute, inRials, SITE_URL } from '@/lib/seo'

/** Actions refresh this when a product changes; this is the safety net. */
export const revalidate = 300

const xml = (text: string) =>
  text
    // Characters XML 1.0 does not allow at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[<>&"']/g, (character) => `&#${character.charCodeAt(0)};`)

/** One entry for every model that can be bought, for Google Merchant Center. */
export async function GET() {
  const items = (await getProducts())
    // Google wants a photo of every product, and does not list courses.
    .filter((product) => !product.isDigital && product.images.length > 0)
    .flatMap((product) =>
      (product.variants ?? []).map((variant) => {
        const model = Object.values(variant.options).join('، ')
        const fields: [string, string][] = [
          ['id', variant.id],
          ['title', [product.nameFa, model].filter(Boolean).join('، ')],
          ['description', product.descriptionFa || product.nameFa],
          ['link', absolute(`/product/${product.slug}`)],
          ['image_link', absolute(product.images[0])],
          ...product.images.slice(1, 11).map((image): [string, string] => ['additional_image_link', absolute(image)]),
          ['availability', product.inStock && variant.stock > 0 ? 'in_stock' : 'out_of_stock'],
          ['price', `${inRials(variant.priceToman)} IRR`],
          ['brand', site.nameFa],
          ['condition', 'new'],
          ['identifier_exists', 'no'],
          ['product_type', product.categoryNameFa],
          ...((product.variants?.length ?? 0) > 1 ? [['item_group_id', product.slug] as [string, string]] : []),
        ]
        return `<item>${fields.map(([name, value]) => `<g:${name}>${xml(value.slice(0, 5000))}</g:${name}>`).join('')}</item>`
      }),
    )
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${xml(site.nameFa)}</title><link>${SITE_URL}</link><description>${xml(site.descriptionFa)}</description>
${items.join('\n')}
</channel></rss>
`
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
