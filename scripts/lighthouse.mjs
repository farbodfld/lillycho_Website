/**
 * Lighthouse on a phone, for the pages a buyer sees first. Prints the median of
 * three runs, one at a time, because two at once slow each other down.
 *
 *   node scripts/lighthouse.mjs https://lillycho.vercel.app
 *   node scripts/lighthouse.mjs http://localhost:3100 result.json
 */
import { writeFile } from 'node:fs/promises'
import { launch } from 'chrome-launcher'
import lighthouse from 'lighthouse'
import { chromium } from 'playwright'

const base = process.argv[2] ?? 'http://localhost:3100'
const PAGES = ['/', '/category/crystals', '/product/chocolate-heart']
const RUNS = 3
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

const rows = {}
for (let run = 0; run < RUNS; run++) {
  for (const path of PAGES) {
    const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox', ...(process.env.CHROME_FLAGS?.split(' ') ?? [])] })
    try {
      const { lhr } = await lighthouse(base + path, { port: chrome.port, output: 'json', logLevel: 'error' })
      const value = (id) => lhr.audits[id].numericValue
      ;(rows[path] ??= []).push({
        performance: Math.round(lhr.categories.performance.score * 100),
        accessibility: Math.round(lhr.categories.accessibility.score * 100),
        bestPractices: Math.round(lhr.categories['best-practices'].score * 100),
        seo: Math.round(lhr.categories.seo.score * 100),
        fcpMs: Math.round(value('first-contentful-paint')),
        lcpMs: Math.round(value('largest-contentful-paint')),
        tbtMs: Math.round(value('total-blocking-time')),
        cls: Number(value('cumulative-layout-shift').toFixed(3)),
        kb: Math.round(value('total-byte-weight') / 1024),
        ttfbMs: Math.round(value('server-response-time')),
        failed: Object.values(lhr.audits).filter((audit) => audit.score !== null && audit.score < 0.9).map((audit) => audit.id),
      })
    } finally {
      // Windows may still hold the profile folder for a moment; that is no failure.
      try { chrome.kill() } catch {}
    }
  }
}

const result = Object.fromEntries(
  Object.entries(rows).map(([path, runs]) => [
    path,
    Object.fromEntries(Object.keys(runs[0]).filter((key) => key !== 'failed').map((key) => [key, median(runs.map((run) => run[key]))])),
  ]),
)
console.table(result)
if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify({ base, at: new Date().toISOString(), result, runs: rows }, null, 1))
