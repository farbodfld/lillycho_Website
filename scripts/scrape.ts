/**
 * Scrapes the live Sazito shop at lillycho.ir into the local data layer.
 *
 *   npm run scrape
 *
 * Every product page on lillycho.ir carries a JSON-LD `Product` block, so the
 * scrape reads structured data rather than guessing at HTML shape. Prices there
 * are in ریال; the site works in تومان, hence the divide by ten.
 *
 * Writes: data/products.ts, public/products/<slug>/*, .scrape-cache/*.html
 */
import { mkdir, writeFile, readFile, access } from 'node:fs/promises'
import { join, extname } from 'node:path'
import sharp from 'sharp'
import { CATALOG, CATEGORY_BY_FA, EXTRA_SLUGS, JEWELS, type JewelName } from './catalog-map'

const ORIGIN = 'https://lillycho.ir'
const ROOT = process.cwd()
const CACHE = join(ROOT, '.scrape-cache')
const IMAGE_DIR = join(ROOT, 'public', 'products')

type Category = 'crystals' | 'chocolates' | 'courses'

interface OptionGroup {
  label: string
  values: string[]
}

interface ScrapedProduct {
  slug: string
  sourceSlug: string
  nameFa: string
  category: Category
  priceToman: number
  priceMaxToman?: number
  inStock: boolean
  descriptionFa: string
  descriptionHtml: string
  images: string[]
  accent: JewelName
  pieceCount?: number
  options?: OptionGroup[]
  rainbow?: true
}

/** Sazito serves percent-encoded Persian paths. */
const productUrl = (sourceSlug: string) => `${ORIGIN}/product/${encodeURIComponent(sourceSlug)}`

async function fetchCached(url: string, cacheKey: string): Promise<string> {
  const file = join(CACHE, `${cacheKey}.html`)
  try {
    await access(file)
    return await readFile(file, 'utf8')
  } catch {
    // Not cached yet.
  }
  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; lillycho-build/1.0)' },
  })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
  const html = await res.text()
  await writeFile(file, html, 'utf8')
  return html
}

/** Pulls the `application/ld+json` block whose `@type` is Product. */
function readProductJsonLd(html: string): Record<string, unknown> | null {
  const pattern = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
  for (const block of html.matchAll(pattern)) {
    try {
      const parsed = JSON.parse(block[1].trim()) as Record<string, unknown>
      if (parsed['@type'] === 'Product') return parsed
    } catch {
      // Sazito emits blocks with stray whitespace; skip anything unparseable.
    }
  }
  return null
}

function categoryFromUrl(categoryUrl: string): Category {
  const fa = decodeURIComponent(categoryUrl).split('/category/')[1]?.replace(/-/g, ' ').trim() ?? ''
  const match = CATEGORY_BY_FA[fa]
  if (!match) throw new Error(`Unmapped category: "${fa}" (${categoryUrl})`)
  return match
}

/**
 * Products with size/type variants carry an `AggregateOffer` that has no
 * `availability`, so stock has to come from Sazito's own meta tag instead.
 * "0" means sold out; a count or "infinite" means orderable.
 */
function stockFromHtml(html: string): boolean {
  const meta = html.match(/property="stockNumber"\s+content="([^"]*)"/)
  if (!meta) return false
  return meta[1] !== '0'
}

/** Reads the price range off a plain `Offer` or an `AggregateOffer`, in ریال. */
function priceRangeRial(offers: unknown): { low: number; high: number } {
  const o = (offers ?? {}) as Record<string, unknown>
  const low = Number(o.price ?? o.lowPrice ?? 0)
  const high = Number(o.highPrice ?? low)
  return { low, high }
}

const ALLOWED_TAGS = new Set(['p', 'strong', 'em', 'br', 'ul', 'ol', 'li'])

/**
 * The JSON-LD description is one flattened paragraph, but the rendered page
 * keeps the brand's real structure. This lifts that markup and reduces it to a
 * tiny safe subset: attributes are dropped (the source inlines `color: rgb(34,
 * 34, 34)`, which would fight the palette) and Sazito's emoji `<img>` tags —
 * served from fonts.gstatic.com, unreachable for the Iranian audience — become
 * the literal emoji from their `alt`.
 */
function descriptionHtmlFrom(html: string): string {
  const block = html.match(
    /<div class="Description__product-description[^"]*"[^>]*data-product="description"[^>]*>([\s\S]*?)<\/div>/,
  )
  if (!block) return ''

  return block[1]
    .replace(/<img[^>]*\balt="([^"]*)"[^>]*>/g, '$1')
    .replace(/<img[^>]*>/g, '')
    .replace(/<\/?([a-zA-Z0-9]+)[^>]*>/g, (tag, name: string) => {
      const lower = name.toLowerCase()
      if (!ALLOWED_TAGS.has(lower)) return ''
      return tag.startsWith('</') ? `</${lower}>` : lower === 'br' ? '<br />' : `<${lower}>`
    })
    .replace(/<p>(?:\s|&nbsp;|<br \/>)*<\/p>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Variant selectors (سایز, نوع شکلات, ...) live in Sazito's rendered form
 * markup rather than in the structured data, so they are read from the HTML.
 */
function optionGroupsFrom(html: string): OptionGroup[] {
  const labels = [...html.matchAll(/<label for="([^"]+)" class="form__control-label[^>]*>/g)]
  const groups: OptionGroup[] = []

  for (const [i, match] of labels.entries()) {
    const start = match.index ?? 0
    const end = i + 1 < labels.length ? (labels[i + 1].index ?? html.length) : html.length
    const values = [
      ...new Set(
        [...html.slice(start, end).matchAll(/class="[^"]*checkbox__label[^"]*">([^<]+)<\/label>/g)]
          .map((m) => m[1].trim())
          .filter(Boolean),
      ),
    ]
    if (values.length) groups.push({ label: match[1].trim(), values })
  }

  return groups
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

/** «۲۴ عددی» and friends — the only piece counts the source states. */
function pieceCountFrom(text: string): number | undefined {
  const persian = text.match(/([۰-۹]+)\s*عددی/)
  if (persian) {
    return Number(persian[1].replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d))))
  }
  const latin = text.match(/(\d+)\s*عددی/)
  return latin ? Number(latin[1]) : undefined
}

async function downloadImages(slug: string, urls: string[]): Promise<string[]> {
  const dir = join(IMAGE_DIR, slug)
  await mkdir(dir, { recursive: true })
  const out: string[] = []

  for (const [i, url] of urls.entries()) {
    const clean = url.split('?')[0]
    const ext = extname(clean).toLowerCase() || '.jpg'
    const base = String(i + 1).padStart(2, '0')
    const webpPath = join(dir, `${base}.webp`)

    try {
      await access(webpPath)
      out.push(`/products/${slug}/${base}.webp`)
      continue
    } catch {
      // Not downloaded yet.
    }

    // Ask the CDN for a generous source width; it downscales server-side.
    const res = await fetch(`${clean}?w=1600`)
    if (!res.ok) {
      console.warn(`  ! image ${res.status} for ${clean}`)
      continue
    }
    const buf = Buffer.from(await res.arrayBuffer())
    await writeFile(join(dir, `${base}${ext}`), buf)
    await sharp(buf)
      .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(webpPath)
    out.push(`/products/${slug}/${base}.webp`)
  }

  return out
}

async function writeProductsFile(products: ScrapedProduct[]) {
  const order: Category[] = ['crystals', 'chocolates', 'courses']
  const sorted = [...products].sort(
    (a, b) =>
      order.indexOf(a.category) - order.indexOf(b.category) ||
      Number(b.inStock) - Number(a.inStock) ||
      b.priceToman - a.priceToman,
  )

  const body = sorted
    .map((p) => {
      const lines = [
        `    slug: ${JSON.stringify(p.slug)},`,
        `    sourceSlug: ${JSON.stringify(p.sourceSlug)},`,
        `    nameFa: ${JSON.stringify(p.nameFa)},`,
        `    category: ${JSON.stringify(p.category)},`,
        `    priceToman: ${p.priceToman},`,
        p.priceMaxToman !== undefined ? `    priceMaxToman: ${p.priceMaxToman},` : null,
        `    inStock: ${p.inStock},`,
        p.pieceCount !== undefined ? `    pieceCount: ${p.pieceCount},` : null,
        `    accent: ${JSON.stringify(p.accent)},`,
        p.rainbow ? '    rainbow: true,' : null,
        p.options?.length ? `    options: ${JSON.stringify(p.options)},` : null,
        `    images: [${p.images.map((i) => JSON.stringify(i)).join(', ')}],`,
        `    descriptionFa: ${JSON.stringify(p.descriptionFa)},`,
        `    descriptionHtml: ${JSON.stringify(p.descriptionHtml)},`,
      ].filter(Boolean)
      return `  {\n${lines.join('\n')}\n  },`
    })
    .join('\n')

  const jewelEntries = Object.entries(JEWELS)
    .map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`)
    .join('\n')

  const header = [
    '// GENERATED by `npm run scrape` from https://lillycho.ir — do not edit by hand.',
    '// Descriptions and prices come verbatim from the live shop JSON-LD.',
    '// Prices are converted from ریال to تومان (divided by ten).',
  ].join('\n')

  const file = `${header}

export const JEWELS = {
${jewelEntries}
} as const

export type JewelName = keyof typeof JEWELS
export type Category = 'crystals' | 'chocolates' | 'courses'

/** A variant selector on the source shop, e.g. سایز → کوچک / متوسط / بزرگ. */
export interface OptionGroup {
  label: string
  values: string[]
}

export interface Product {
  /** Latin routing slug. */
  slug: string
  /** Persian slug on lillycho.ir, kept so the scrape can be re-run. */
  sourceSlug: string
  nameFa: string
  category: Category
  /** Lowest price across variants, in تومان. */
  priceToman: number
  /** Present only when variants price differently; the top of the range. */
  priceMaxToman?: number
  inStock: boolean
  pieceCount?: number
  accent: JewelName
  /** Multi-flavour products shown with the full jewel range rather than one accent. */
  rainbow?: true
  options?: OptionGroup[]
  images: string[]
  /** Flattened copy from JSON-LD; used for meta descriptions and previews. */
  descriptionFa: string
  /** The brand's own copy with its paragraph structure, reduced to a safe tag subset. */
  descriptionHtml: string
}

export const products: Product[] = [
${body}
]

export const productBySlug = (slug: string): Product | undefined =>
  products.find((p) => p.slug === slug)

export const productsByCategory = (category: Category): Product[] =>
  products.filter((p) => p.category === category)
`

  await writeFile(join(ROOT, 'data', 'products.ts'), file, 'utf8')
}

async function main() {
  await mkdir(CACHE, { recursive: true })
  await mkdir(IMAGE_DIR, { recursive: true })

  console.log('-> home page')
  const home = await fetchCached(`${ORIGIN}/`, 'home')
  const discovered = [
    ...new Set([...home.matchAll(/href="\/product\/([^"]+)"/g)].map((m) => decodeURIComponent(m[1]))),
  ]
  const sourceSlugs = [...new Set([...discovered, ...EXTRA_SLUGS])]
  console.log(`   ${discovered.length} linked products, ${sourceSlugs.length} with extras`)

  const unmapped = sourceSlugs.filter((s) => !CATALOG[s])
  if (unmapped.length) {
    throw new Error(`No entry in scripts/catalog-map.ts for:\n  ${unmapped.join('\n  ')}`)
  }

  const products: ScrapedProduct[] = []

  for (const sourceSlug of sourceSlugs) {
    const mapping = CATALOG[sourceSlug]
    const html = await fetchCached(productUrl(sourceSlug), `product-${mapping.slug}`)
    const ld = readProductJsonLd(html)
    if (!ld) {
      console.warn(`  ! no Product JSON-LD for ${sourceSlug}`)
      continue
    }

    const rawImages = (Array.isArray(ld.image) ? ld.image : [ld.image]).filter(
      (u): u is string => typeof u === 'string' && u.length > 0,
    )
    const descriptionFa = String(ld.description ?? '').trim()
    const pieceCount = pieceCountFrom(descriptionFa)
    const { low, high } = priceRangeRial(ld.offers)
    const options = optionGroupsFrom(html)

    const product: ScrapedProduct = {
      slug: mapping.slug,
      sourceSlug,
      nameFa: String(ld.name ?? '').trim(),
      category: categoryFromUrl(String(ld.category ?? '')),
      priceToman: Math.round(low / 10),
      ...(high > low ? { priceMaxToman: Math.round(high / 10) } : {}),
      inStock: stockFromHtml(html),
      descriptionFa,
      descriptionHtml: descriptionHtmlFrom(html),
      images: await downloadImages(mapping.slug, rawImages),
      accent: mapping.accent,
      ...(pieceCount !== undefined ? { pieceCount } : {}),
      ...(options.length ? { options } : {}),
      ...(mapping.rainbow ? { rainbow: true as const } : {}),
    }

    products.push(product)
    const stock = product.inStock ? 'موجود  ' : 'ناموجود'
    const range = product.priceMaxToman ? `-${product.priceMaxToman}` : ''
    console.log(
      `  ok ${product.slug.padEnd(26)} ${String(product.priceToman).padStart(9)}${range.padEnd(9)}T  ${stock}  ${product.images.length} img  ${product.options?.length ?? 0} opt`,
    )
  }

  await writeProductsFile(products)

  // Pages whose copy is reused verbatim; cached for manual reading, not parsed.
  for (const [name, path] of [
    ['about', 'درباره-ما'],
    ['contact', 'تماس-با-ما'],
  ] as const) {
    await fetchCached(`${ORIGIN}/${encodeURIComponent(path)}`, `page-${name}`)
  }

  console.log(`\n${products.length} products -> data/products.ts`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
