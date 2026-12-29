/**
 * Compares the catalogue with the live shop at lillycho.ir.
 *
 *   npm run catalog:sync                          prints the differences, changes nothing
 *   npm run catalog:sync -- --only=price,stock    only these kinds
 *   npm run catalog:sync -- --apply               writes them to the database
 *
 * Kinds: price, stock, name, category, variant, new, gone. Texts that differ are
 * listed and never written, because they are edited in the panel.
 *
 * Every page is read fresh. Categories are matched by name with the ones in the
 * database. When writing: a new product is made hidden, with its photos copied;
 * a product or model that is no longer there is hidden, never deleted; and a
 * model that can be ordered there without being counted keeps its stock here,
 * because nobody knows the number.
 */
import 'dotenv/config'
import type { Prisma } from '@prisma/client'
import { newSlug, optionsOf, syncOptionValues, TX } from '../lib/admin-catalog'
import { audit } from '../lib/audit'
import { db, dbSchema } from '../lib/db'
import { formatDays, formatNumber } from '../lib/format'
import { treatPhoto } from '../lib/product-photo'
import { sanitizeDescription } from '../lib/sanitize-html'
import { getOrderDays } from '../lib/settings'
import { storeProductPhoto } from '../lib/storage'
import { CATALOG } from './catalog-map'
import { compare, KINDS, modelName, sameName, type Change, type Kind } from './lib/catalog-diff'
import { readDays, readProduct, type SourceProduct } from './lib/sazito'
import { gunzipSync } from 'node:zlib'

const ORIGIN = 'https://lillycho.ir'
const ACTOR = { id: 'catalog-sync', name: 'catalog:sync' }

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const onlyArg = args.find((arg) => arg.startsWith('--only='))?.slice(7).split(',') as Kind[] | undefined
const unknown = [
  ...args.filter((arg) => arg !== '--apply' && !arg.startsWith('--only=')),
  ...(onlyArg ?? []).filter((kind) => !KINDS.includes(kind)),
]
if (unknown.length) throw new Error(`Not understood: ${unknown.join(', ')}. Kinds are ${KINDS.join(', ')}.`)

async function get(url: string): Promise<Response | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; catalog-sync/1.0)' },
        signal: AbortSignal.timeout(20_000),
      })
      if (response.status === 404 || response.status === 410) return null
      if (!response.ok) throw new Error(`${response.status} for ${decodeURIComponent(url)}`)
      return response
    } catch (cause) {
      // One page that cannot be read must never look like a product that is gone.
      if (attempt === 3) throw cause
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000))
    }
  }
}

async function readSitemap(url: string): Promise<string[]> {
  const response = await get(url)
  if (!response) throw new Error(`No sitemap at ${url}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const xml = (bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes).toString('utf8')
  const links = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim())
  const nested = links.filter((link) => /\.xml(\.gz)?$/.test(link) && link.startsWith(ORIGIN))
  return [...links, ...(await Promise.all(nested.map(readSitemap))).flat()]
}

const productUrl = (sourceSlug: string) => `${ORIGIN}/product/${encodeURIComponent(sourceSlug)}`

async function readShop(known: string[]) {
  const links = await readSitemap(`${ORIGIN}/sitemap.xml`)
  const listed = links.map(decodeURI).filter((link) => link.startsWith(`${ORIGIN}/product/`)).map((link) => link.slice(`${ORIGIN}/product/`.length))
  if (!listed.length) throw new Error('The sitemap lists no products, so nothing was compared.')
  // Ones we know but the sitemap leaves out may still have a page.
  const queue = [...new Set([...listed, ...known])]
  const products: SourceProduct[] = []
  let days: string | null = null
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const html = await (await get(productUrl(slug)))?.text()
        const product = html ? readProduct(html, slug) : null
        if (product) products.push(product)
        else if (listed.includes(slug)) throw new Error(`The page of «${slug}» could not be understood.`)
        days ??= html ? readDays(html) : null
      }
    }),
  )
  return { products: products.sort((a, b) => listed.indexOf(a.sourceSlug) - listed.indexOf(b.sourceSlug)), days, listed: listed.length }
}

const TITLES: Record<Kind, string> = {
  new: 'New there',
  gone: 'No longer there',
  name: 'Name',
  category: 'Category',
  price: 'Price (toman)',
  stock: 'Stock',
  variant: 'Models',
  text: 'Description (never written)',
}

function line(change: Change): string {
  const { product } = change
  switch (change.kind) {
    case 'price':
      return `${product} | ${change.model}: ${formatNumber(change.from)} → ${formatNumber(change.to)}`
    case 'stock':
      return `${product} | ${change.model}: ${formatNumber(change.from)} → ${change.to === null ? 'موجود، تعداد نامعلوم' : formatNumber(change.to)}`
    case 'name':
      return `${change.from} → ${change.to}`
    case 'category':
      return `${product}: ${change.from} → ${change.to}${change.categoryId ? '' : ' (دسته‌ی تازه)'}`
    case 'variant':
      return 'add' in change ? `${product} | + ${change.model}: ${formatNumber(change.add.priceToman)}` : `${product} | − ${change.model}`
    case 'new': {
      const { variants } = change.source
      const models = variants.map((variant) => `${modelName(variant.options)} ${formatNumber(variant.priceToman)}${variant.stock === 0 ? ' ناموجود' : ''}`)
      return `${product} | ${change.categoryFa}${change.categoryId ? '' : ' (دسته‌ی تازه)'} | ${models.join(' / ')}`
    }
    default:
      return product
  }
}

const withoutPhoto: string[] = []

/** Their photo, copied into our own storage, with the version for a coloured tile. */
async function copyPhoto(url: string) {
  // A photo that cannot be had now is added in the panel; the product is hidden until then.
  const response = await get(url).catch(() => null)
  if (!response) {
    withoutPhoto.push(url)
    return null
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  const stored = await storeProductPhoto(new File([bytes], 'photo'))
  const treated = await treatPhoto(Buffer.from(bytes)).catch(() => null)
  return { url: stored, tileUrl: treated && (await storeProductPhoto(new File([new Uint8Array(treated)], 'tile.webp'))) }
}

async function categoryFor(tx: Prisma.TransactionClient, nameFa: string) {
  const all = await tx.category.findMany({ orderBy: { sortOrder: 'asc' } })
  const found = all.find((category) => sameName(category.nameFa) === sameName(nameFa))
  if (found) return found.id
  const made = await tx.category.create({ data: { slug: newSlug('c'), nameFa, sortOrder: (all.at(-1)?.sortOrder ?? -1) + 1 } })
  await audit(ACTOR, 'category.save', made.id, { nameFa, slug: made.slug }, tx)
  return made.id
}

const lastPlace = async (tx: Prisma.TransactionClient, categoryId: string) =>
  ((await tx.product.findFirst({ where: { categoryId }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } }))?.sortOrder ?? -1) + 1

/** Writes one change. False when there was nothing certain to write. */
async function write(change: Change): Promise<boolean> {
  if (change.kind === 'text' || (change.kind === 'stock' && change.to === null)) return false
  const photos = change.kind === 'new' ? (await Promise.all(change.source.images.map(copyPhoto))).filter((photo) => photo !== null) : []

  await db.$transaction(async (tx) => {
    switch (change.kind) {
      case 'price':
        await tx.productVariant.update({ where: { id: change.variantId }, data: { priceToman: change.to } })
        return audit(ACTOR, 'variant.update', change.variantId, { product: change.product, from: change.from, priceToman: change.to }, tx)
      case 'stock':
        await tx.productVariant.update({ where: { id: change.variantId }, data: { stock: change.to! } })
        return audit(ACTOR, 'variant.update', change.variantId, { product: change.product, from: change.from, stock: change.to }, tx)
      case 'name':
        await tx.product.update({ where: { id: change.productId }, data: { nameFa: change.to } })
        return audit(ACTOR, 'product.update', change.productId, { from: change.from, nameFa: change.to }, tx)
      case 'category': {
        const categoryId = await categoryFor(tx, change.to)
        await tx.product.update({ where: { id: change.productId }, data: { categoryId, sortOrder: await lastPlace(tx, categoryId) } })
        return audit(ACTOR, 'product.update', change.productId, { product: change.product, category: change.to }, tx)
      }
      case 'gone':
        await tx.product.update({ where: { id: change.productId }, data: { isActive: false } })
        return audit(ACTOR, 'product.update', change.productId, { product: change.product, isActive: false }, tx)
      case 'variant': {
        if ('hide' in change) {
          // Hiding the last one would leave a product nobody can buy.
          const others = await tx.productVariant.count({ where: { productId: change.productId, isActive: true, id: { not: change.hide } } })
          if (!others) throw new Error(`It is the only model of «${change.product}». Change it in the panel.`)
          await tx.productVariant.update({ where: { id: change.hide }, data: { isActive: false } })
          return audit(ACTOR, 'variant.update', change.hide, { product: change.product, isActive: false }, tx)
        }
        const groups = await tx.productOptionGroup.findMany({ where: { productId: change.productId } })
        // A model with other choices than the product has here needs a person.
        const labels = Object.keys(change.add.options).map(sameName).sort().join()
        if (labels !== groups.map((group) => sameName(group.label)).sort().join()) {
          throw new Error(`«${change.product}» has other options there. Add «${change.model}» in the panel.`)
        }
        const options = Object.fromEntries(
          groups.map(({ label }) => [label, Object.entries(change.add.options).find(([theirs]) => sameName(theirs) === sameName(label))![1]]),
        )
        const last = await tx.productVariant.findFirst({ where: { productId: change.productId }, orderBy: { sortOrder: 'desc' } })
        const made = await tx.productVariant.create({
          data: { productId: change.productId, options, priceToman: change.add.priceToman, stock: change.add.stock ?? 0, sortOrder: (last?.sortOrder ?? -1) + 1 },
        })
        await syncOptionValues(tx, change.productId)
        return audit(ACTOR, 'variant.create', made.id, { product: change.product, options: optionsOf(made) }, tx)
      }
      case 'new': {
        const { source } = change
        const categoryId = await categoryFor(tx, change.categoryFa)
        const named = CATALOG[source.sourceSlug]
        const taken = named && (await tx.product.findUnique({ where: { slug: named.slug }, select: { id: true } }))
        const labels = [...new Set(source.variants.flatMap((variant) => Object.keys(variant.options)))]
        const made = await tx.product.create({
          data: {
            slug: named && !taken ? named.slug : newSlug('p'),
            sourceSlug: source.sourceSlug,
            nameFa: source.nameFa,
            descriptionHtml: sanitizeDescription(source.descriptionHtml),
            descriptionFa: source.descriptionHtml.replace(/<[^>]*>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim(),
            ...(named ? { accent: named.accent } : {}),
            isActive: false,
            categoryId,
            sortOrder: await lastPlace(tx, categoryId),
            images: { create: photos.map((photo, sortOrder) => ({ ...photo, sortOrder, alt: `${source.nameFa} — لی‌لی‌چو` })) },
            optionGroups: { create: labels.map((label, sortOrder) => ({ label, sortOrder })) },
            variants: {
              create: source.variants.map((variant, sortOrder) => ({
                options: variant.options, priceToman: variant.priceToman, stock: variant.stock ?? 0, sortOrder, isDefault: sortOrder === 0,
              })),
            },
          },
        })
        await syncOptionValues(tx, made.id)
        return audit(ACTOR, 'product.create', made.id, { product: made.slug, nameFa: made.nameFa }, tx)
      }
    }
  }, TX)
  return true
}

async function main() {
  const [products, categories, days] = await Promise.all([
    db.product.findMany({
      include: { category: { select: { id: true, nameFa: true } }, variants: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    }),
    db.category.findMany({ select: { id: true, nameFa: true } }),
    getOrderDays(),
  ])
  const shop = await readShop(products.flatMap((product) => product.sourceSlug ?? []))
  const all = compare(
    shop.products,
    products.map((product) => ({ ...product, variants: product.variants.map((variant) => ({ ...variant, options: optionsOf(variant) })) })),
    categories,
  )
  const changes = onlyArg ? all.filter((change) => onlyArg.includes(change.kind)) : all

  console.log(`lillycho.ir: ${shop.products.length} products (${shop.listed} in its sitemap). Schema "${dbSchema}": ${products.length} products, ${categories.length} categories.`)
  for (const kind of ['new', 'gone', 'name', 'category', 'price', 'stock', 'variant', 'text'] as const) {
    const rows = changes.filter((change) => change.kind === kind)
    if (rows.length) console.log(`\n${TITLES[kind]}: ${rows.length}\n${rows.map((change) => `  ${line(change)}`).join('\n')}`)
  }
  console.log(`\nDelivery there: ${shop.days ?? 'not found'}. Here: ${formatDays(days.ready)}, custom orders ${formatDays(days.custom)}. Change it under تنظیمات.`)

  if (!apply) {
    console.log('\nNothing was changed. Add --apply to write this.')
    return
  }
  let written = 0
  const left: string[] = []
  for (const change of changes) {
    try {
      if (await write(change)) written++
      else left.push(line(change))
    } catch (cause) {
      left.push(`${line(change)} (${cause instanceof Error ? cause.message : cause})`)
      process.exitCode = 1
    }
  }
  if (withoutPhoto.length) console.log(`\nPhotos that could not be copied, to be added in the panel:\n${withoutPhoto.map((url) => `  ${url}`).join('\n')}`)
  console.log(`\nWritten to "${dbSchema}": ${written}. Left alone: ${left.length}${left.length ? `\n${left.map((text) => `  ${text}`).join('\n')}` : ''}`)
}

main()
  .catch((cause) => {
    console.error(cause instanceof Error ? cause.message : cause)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
