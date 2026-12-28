/**
 * Checks scripts/demo-reset.mjs on the `test` schema: orders go, the stock they
 * took comes back, products and staff stay, and a dry run or a production
 * setting changes nothing.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { connectTestDb } from './lib/test-db.mjs'

const db = await connectTestDb()
const one = async (sql, params) => (await db.query(sql, params)).rows[0]
let failed = 0
const check = (label, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`)
  if (!ok) failed++
}
const reset = (args = [], env = {}) =>
  spawnSync(process.execPath, ['scripts/demo-reset.mjs', ...args], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  })

const variant = await one('select id, stock from product_variant where stock > 5 limit 1')
for (const [n, status, quantity] of [[1, 'PENDING_PAYMENT', 1], [2, 'DELIVERED', 2], [3, 'CANCELLED', 1]]) {
  await db.query(
    `insert into "order" (id, "orderNumber", status, "customerName", "customerPhone", "subtotalToman", "totalToman", "accessToken", "updatedAt")
     values ($1, $1, $2::"OrderStatus", 'تست', '09120000000', 1, 1, $1, now())`, [`reset-${n}`, status])
  await db.query(
    `insert into order_item (id, "orderId", "variantId", "productSlug", "productNameFa", "unitPriceToman", quantity, "lineTotalToman")
     values ($1, $1, $2, 'x', 'x', 1, $3, 1)`, [`reset-${n}`, variant.id, quantity])
}
await db.query('update product_variant set stock = stock - 3 where id = $1', [variant.id])
const counts = () =>
  one(`select (select count(*)::int from "order") orders, (select count(*)::int from cart) carts,
       (select count(*)::int from product) products, (select count(*)::int from "user") users,
       (select stock from product_variant where id = $1) stock`, [variant.id])
const before = await counts()

check('refuses outside the demo', reset(['--yes'], { APP_ENV: 'production' }).status === 1)
check('a dry run succeeds', reset().status === 0)
check('neither changed anything', JSON.stringify(await counts()) === JSON.stringify(before))

const done = reset(['--yes'])
const folder = done.stdout.match(/rows to (.+)/)?.[1]?.trim()
const after = await counts()
check('orders and carts are gone', done.status === 0 && after.orders === 0 && after.carts === 0)
check('stock is back, without counting the cancelled order twice', after.stock === variant.stock)
check('products and accounts stay', after.products === before.products && after.users === before.users)
check('everything was exported first', Boolean(folder) && existsSync(`${folder}/order.json`))
if (folder) await rm(folder, { recursive: true })
if (failed) console.log(done.stdout, done.stderr)
await db.end()
process.exitCode = failed ? 1 : 0
