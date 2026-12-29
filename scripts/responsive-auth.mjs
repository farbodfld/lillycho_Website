/**
 * Overflow, 44px tap targets and console errors on the signed-in pages
 * (/account/*, /admin/*) at four widths. A throwaway admin with one address
 * and one custom-order request gets a session written to the database and is deleted afterwards.
 *
 *   node scripts/responsive-auth.mjs    # against a running server
 */
import { randomBytes, createHmac } from 'node:crypto'
import { connectTestDb } from './lib/test-db.mjs'
import { chromium } from 'playwright'
const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const db = await connectTestDb()
const uid = 'e2e_' + randomBytes(8).toString('hex'), token = randomBytes(24).toString('hex')
await db.query(`insert into "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt") values($1,'تست','e2e-r-' || $1 || '@lillycho.test',true,'admin',now(),now())`, [uid])
await db.query(`insert into session(id,token,"userId","expiresAt","createdAt","updatedAt") values($1,$2,$3,now()+interval '1 hour',now(),now())`, ['e2e_' + randomBytes(8).toString('hex'), token, uid])
await db.query(`insert into address(id,"userId","fullName",phone,province,city,line1,"isDefault","createdAt","updatedAt") values($1,$2,'تست','09120000000','تهران','تهران','خیابان یک، کوچه دو، پلاک سه، واحد چهار',true,now(),now())`, ['e2e_' + randomBytes(8).toString('hex'), uid])
await db.query(`insert into custom_order_request(id,"userId",occasion,"productType","chocolateTypes",quantity,"cardMessage",name,phone,instagram,status,"createdAt","updatedAt") values($1,$2,'تولد','باکس شکلات',ARRAY['شیری','تلخ'],'۲۰ عدد','تولدت مبارک عزیزم، امیدوارم سال خیلی خوبی داشته باشی','تست','09120000000','lillycho_test','NEW',now(),now())`, ['e2e_' + randomBytes(8).toString('hex'), uid])
const cookie = encodeURIComponent(`${token}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(token).digest('base64')}`)
const browser = await chromium.launch()
let bad = 0
try {
for (const width of [360, 390, 768, 1280]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } })
  await ctx.addCookies([{ name: 'better-auth.session_token', value: cookie, url: BASE }])
  const page = await ctx.newPage()
  const errors = []; page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  for (const path of ['/account', '/account/orders', '/account/addresses', '/admin', '/admin/home', '/admin/products', '/admin/products?category=chocolates', '/admin/products/new', '/admin/products/chocolate-heart', '/admin/categories', '/admin/orders', '/admin/messages', '/admin/custom-orders', '/admin/coupons', '/admin/shipping', '/admin/settings', '/admin/admins', '/admin/stats', '/admin/errors', '/admin/recover']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    const r = await page.evaluate(() => {
      const d = document.documentElement
      const small = []
      for (const el of document.querySelectorAll('a, button, input, select, textarea, summary')) {
        const b = el.getBoundingClientRect(); if (!b.width || !b.height || (b.width <= 1 && b.height <= 1)) continue
        const l = el.closest('label')?.getBoundingClientRect() ?? b
        if (Math.max(b.height, l.height) < 43.5 || Math.max(b.width, l.width) < 43.5) small.push(`${el.tagName} ${Math.round(b.width)}x${Math.round(b.height)} "${(el.textContent||el.name||'').trim().slice(0,20)}"`)
      }
      return { overflow: d.scrollWidth - d.clientWidth, small: [...new Set(small)].slice(0, 4) }
    })
    const msgs = [...(r.overflow > 0 ? [`overflow ${r.overflow}px`] : []), ...r.small, ...errors.splice(0).map(e => 'console ' + e.slice(0, 90))]
    if (msgs.length) { bad++; console.log(`${width} ${path}: ${msgs.join(' | ')}`) }
  }
  await ctx.close()
}
} finally {
  // Only its own: other scripts with test users run beside it.
  await db.query(`delete from custom_order_request where "userId" = $1`, [uid])
  await db.query(`delete from "user" where id = $1`, [uid]); await browser.close(); await db.end()
}
console.log(bad ? `${bad} problems` : 'authenticated pages clean')
