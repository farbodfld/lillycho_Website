/**
 * Seeds the database from the catalogue that was scraped off lillycho.ir.
 *
 *   npx prisma db seed
 *
 * This is the one-time migration away from Sazito: it reads the generated
 * `data/products.ts` — all 33 products with their verbatim Persian copy, jewel
 * accents, option groups and price ranges — and turns them into categories,
 * products, variants and images. After this runs, the database is the source of
 * truth and `scripts/scrape.ts` is only a re-import tool.
 *
 * Idempotent, keyed on slug. Running it twice changes nothing, so it is safe to
 * re-run after a schema change or against a fresh branch database.
 *
 * It deliberately does **not** touch orders, carts or users.
 */
import { PrismaClient, type JewelAccent, type Prisma } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { bestSellers, occasions } from '../data/home-picks'
import { products, type Product } from '../data/products'
import { connectionFor } from '../lib/db-connection.mjs'
import { categoryMeta, contact, orderPolicy } from '../data/site'

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
if (!connectionString) throw new Error('DIRECT_URL or DATABASE_URL must be set to seed.')

const schema = new URL(connectionString).searchParams.get('schema') ?? 'public'
const db = new PrismaClient({ adapter: new PrismaPg(connectionFor(connectionString), { schema }) })

/** Every combination of one value per option group, in declaration order. */
function cartesian(groups: { label: string; values: string[] }[]): Record<string, string>[] {
  return groups.reduce<Record<string, string>[]>(
    (acc, group) => acc.flatMap((row) => group.values.map((value) => ({ ...row, [group.label]: value }))),
    [{}],
  )
}

/**
 * The source shop only published the *lowest* price and, for variant products,
 * the highest. The individual variant prices were never exposed, so they are
 * interpolated across the range in declaration order and the brand corrects
 * them in the admin panel. The first variant always carries the real published
 * price, which is the one the storefront shows.
 */
function variantPrices(product: Product, count: number): number[] {
  const min = product.priceToman
  const max = product.priceMaxToman ?? product.priceToman
  if (count === 1 || max === min) return Array.from({ length: count }, () => min)

  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    // Rounded to whole thousands — nobody prices a chocolate at ۷۵۵,۳۳۳ تومان.
    return Math.round((min + (max - min) * t) / 1000) * 1000
  })
}

/** The copy `npm run photos` made of a photo, when it made one. */
function preparedCopy(url: string): string | null {
  const copy = url.replace(/\.\w+$/, '-tile.webp')
  return existsSync(join('public', copy)) ? copy : null
}

async function seedHomePage() {
  for (const [index, slug] of bestSellers.entries()) {
    await db.product.update({ where: { slug }, data: { bestSellerRank: index + 1 } })
  }
  for (const [index, { slug, ...occasion }] of occasions.entries()) {
    await db.occasion.create({ data: { ...occasion, sortOrder: index + 1, product: { connect: { slug } } } })
  }
  console.log(`  home page: ${bestSellers.length} best sellers, ${occasions.length} occasions`)
}

async function seedCategories() {
  const order: (keyof typeof categoryMeta)[] = ['crystals', 'chocolates', 'courses']
  for (const [index, slug] of order.entries()) {
    const meta = categoryMeta[slug]
    await db.category.upsert({
      where: { slug },
      update: { nameFa: meta.labelFa, leadFa: meta.leadFa, sortOrder: index },
      create: { slug, nameFa: meta.labelFa, leadFa: meta.leadFa, sortOrder: index },
    })
  }
  console.log(`  categories: ${order.length}`)
}

/**
 * Imports one product from the Sazito snapshot — once.
 *
 * The database is the source of truth now: once a product exists, the brand
 * edits it in the admin panel, and a re-run of this seed must not undo that
 * (rename it back, re-show a hidden product, delete uploaded photos or reset
 * stock). So an existing slug is skipped entirely. Returns the variant count
 * created, or null when skipped.
 */
async function seedProduct(product: Product, index: number): Promise<number | null> {
  if (await db.product.findUnique({ where: { slug: product.slug }, select: { id: true } })) {
    return null
  }

  const category = await db.category.findUniqueOrThrow({ where: { slug: product.category } })
  const isDigital = product.category === 'courses'

  const data = {
    sourceSlug: product.sourceSlug,
    nameFa: product.nameFa,
    descriptionFa: product.descriptionFa,
    descriptionHtml: product.descriptionHtml,
    accent: product.accent as JewelAccent,
    rainbow: product.rainbow ?? false,
    pieceCount: product.pieceCount ?? null,
    isDigital,
    isActive: true,
    sortOrder: index,
    categoryId: category.id,
  }

  const saved = await db.product.upsert({
    where: { slug: product.slug },
    update: data,
    create: { slug: product.slug, ...data },
  })

  // Option groups and their values.
  const groups = product.options ?? []
  for (const [groupIndex, group] of groups.entries()) {
    const savedGroup = await db.productOptionGroup.upsert({
      where: { productId_label: { productId: saved.id, label: group.label } },
      update: { sortOrder: groupIndex },
      create: { productId: saved.id, label: group.label, sortOrder: groupIndex },
    })
    for (const [valueIndex, value] of group.values.entries()) {
      await db.productOptionValue.upsert({
        where: { groupId_value: { groupId: savedGroup.id, value } },
        update: { sortOrder: valueIndex },
        create: { groupId: savedGroup.id, value, sortOrder: valueIndex },
      })
    }
  }

  // Variants: one per combination, or a single unnamed one for simple products.
  const combinations = groups.length ? cartesian(groups) : [{}]
  const prices = variantPrices(product, combinations.length)

  // The source only told us whether the *product* is in stock, not per variant.
  // Ten is a placeholder the brand corrects in the admin panel; zero would make
  // the whole catalogue look sold out on first run.
  const startingStock = product.inStock ? 10 : 0

  const existing = await db.productVariant.findMany({ where: { productId: saved.id } })
  const keptIds: string[] = []

  for (const [i, options] of combinations.entries()) {
    const signature = JSON.stringify(options)
    const match = existing.find((v) => JSON.stringify(v.options) === signature)

    const variant = match
      ? await db.productVariant.update({
          where: { id: match.id },
          data: { isDefault: i === 0, sortOrder: i, isActive: true },
        })
      : await db.productVariant.create({
          data: {
            productId: saved.id,
            options: options as Prisma.InputJsonValue,
            priceToman: prices[i],
            stock: startingStock,
            isDefault: i === 0,
            sortOrder: i,
          },
        })

    keptIds.push(variant.id)
  }

  // A re-import after the brand removed an option should not leave orphans
  // behind, but a variant that has already been ordered is only deactivated.
  for (const variant of existing) {
    if (keptIds.includes(variant.id)) continue
    const ordered = await db.orderItem.count({ where: { variantId: variant.id } })
    if (ordered > 0) {
      await db.productVariant.update({ where: { id: variant.id }, data: { isActive: false } })
    } else {
      await db.productVariant.delete({ where: { id: variant.id } })
    }
  }

  // Images, in the order the scrape found them.
  await db.productImage.deleteMany({ where: { productId: saved.id } })
  if (product.images.length) {
    await db.productImage.createMany({
      data: product.images.map((url, i) => ({
        productId: saved.id,
        url,
        tileUrl: preparedCopy(url),
        alt: `${product.nameFa} — لی‌لی‌چو`,
        sortOrder: i,
      })),
    })
  }

  return combinations.length
}

async function seedShippingMethods() {
  // The two carriers the brand actually names. Costs are placeholders the brand
  // sets in the admin panel — the live shop quotes them per order.
  const methods = [
    { nameFa: 'تیپاکس', descriptionFa: 'ارسال به سراسر ایران، هزینه بر عهده مشتری.', costToman: 0, estimatedDaysMin: 3, estimatedDaysMax: 4, sortOrder: 0 },
    { nameFa: 'اسنپ', descriptionFa: 'ارسال درون‌شهری تهران.', costToman: 0, estimatedDaysMin: 1, estimatedDaysMax: 1, sortOrder: 1 },
  ]

  for (const method of methods) {
    const existing = await db.shippingMethod.findFirst({ where: { nameFa: method.nameFa } })
    if (existing) continue
    await db.shippingMethod.create({ data: method })
  }
  console.log(`  shipping methods: ${methods.length}`)
}

async function seedSettings() {
  // Things the brand should be able to change without a deploy.
  const settings: Record<string, Prisma.InputJsonValue> = {
    'payment.card_to_card': {
      cardNumber: '',
      cardHolder: '',
      bankNameFa: '',
      // Shown above the card number at checkout.
      noteFa: 'بعد از واریز، رسید رو همین‌جا آپلود کن تا سفارشت رو تأیید کنیم.',
    },
    'order.policy': orderPolicy.map((item) => ({ titleFa: item.titleFa, bodyFa: item.bodyFa })),
    'contact.channels': {
      phone: contact.phone,
      instagram: contact.instagram.url,
      telegram: contact.telegram.url,
      whatsapp: contact.whatsapp.url,
      bale: contact.bale.url,
    },
    'order.lead_days': { ready: 4, custom: 5 },
  }

  for (const [key, value] of Object.entries(settings)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value } })
  }
  console.log(`  settings: ${Object.keys(settings).length}`)
}

async function main() {
  console.log(`seeding schema "${schema}"…`)
  await seedCategories()

  let variants = 0
  let imported = 0
  // A few at a time: every query is a round trip to the database's region.
  const queue = [...products.entries()]
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const created = await seedProduct(next[1], next[0])
      if (created === null) continue
      imported++
      variants += created
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  console.log(
    `  products: ${imported} imported, ${products.length - imported} already in the database (left untouched)  variants: ${variants}`,
  )

  // Only into an empty shop: afterwards the choice is the brand's.
  if (imported === products.length) await seedHomePage()
  await seedShippingMethods()
  await seedSettings()
  console.log('done.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
