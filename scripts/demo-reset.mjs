/**
 * Empties what visitors of the demo left behind, so it can be shown afresh.
 *
 *   npm run demo:reset              # only says what would go
 *   npm run demo:reset -- --yes     # exports everything first, then does it
 *
 * Goes: orders with their payments and messages, carts, custom order requests,
 * stock alerts, counters, conversations with the AI and what it proposed. Stock
 * those orders took is put back and coupons are unused again. Stays: products,
 * prices, photos, settings, coupons, shipping, customer accounts and staff.
 *
 * Refuses unless APP_ENV=demo, so it cannot empty the real shop.
 */
import 'dotenv/config'
import pg from 'pg'
import { connectionFor } from '../lib/db-connection.mjs'
import { exportSchema } from './lib/export.mjs'

if (process.env.APP_ENV !== 'demo') {
  console.error('Refusing: this only runs with APP_ENV=demo in .env.')
  process.exit(1)
}

const EMPTIED = [
  'order', 'cart', 'custom_order_request', 'stock_alert', 'message', 'mock_bank_payment', 'action_limit',
  'ai_proposal', 'ai_message', 'ai_conversation',
]

const url = process.env.DIRECT_URL ?? ''
const schema = new URL(url).searchParams.get('schema') ?? 'public'
const db = new pg.Client(connectionFor(url))
await db.connect()
try {
  await db.query(`select set_config('search_path', $1, false)`, [schema])
  console.log(`Schema "${schema}":`)
  for (const table of EMPTIED) {
    const { rows } = await db.query(`select count(*)::int as n from "${table}"`)
    console.log(`  ${String(rows[0].n).padStart(5)}  ${table}`)
  }

  if (!process.argv.includes('--yes')) {
    console.log('Nothing was changed. Add --yes to export everything and then remove these rows.')
  } else {
    const saved = await exportSchema(db, schema)
    console.log(`Exported ${saved.rows} rows to ${saved.folder}`)
    await db.query('begin')
    try {
      // Cancelled orders, and refunds before shipping, already gave theirs back.
      const { rowCount } = await db.query(`
        update product_variant v set stock = v.stock + taken.quantity
        from (
          select i."variantId" as id, sum(i.quantity)::int as quantity
          from order_item i join "order" o on o.id = i."orderId"
          where o.status <> 'CANCELLED' and not (o.status = 'REFUNDED' and o."deliveredAt" is null)
          group by 1
        ) taken
        where v.id = taken.id`)
      for (const table of EMPTIED) await db.query(`delete from "${table}"`)
      await db.query('update coupon set "usedCount" = 0')
      await db.query('commit')
      console.log(`Done. Stock put back on ${rowCount} variants. Prerendered pages follow within five minutes.`)
    } catch (cause) {
      await db.query('rollback')
      throw cause
    }
  }
} finally {
  await db.end()
}
