import { readFileSync } from 'node:fs'

/**
 * Checks every colour pair the site actually uses against WCAG AA.
 *
 *   node scripts/contrast.mjs
 *
 * Exits non-zero on any failure, so it doubles as a QA gate. Pairs are declared
 * here rather than scraped from the CSS: the point is to assert the intended
 * combinations, including ones that only appear in a hover or focus state.
 */

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')
const types = readFileSync(new URL('../lib/catalog-types.ts', import.meta.url), 'utf8')
const block = (from) => css.slice(css.indexOf(from), css.indexOf('}', css.indexOf(from)))
const colours = (text, pattern) => Object.fromEntries([...text.matchAll(pattern)].map(([, name, hex]) => [name, hex]))

/** Read from the source, so the check cannot drift from the site. */
const PALETTE = { white: '#ffffff', ...colours(block('@theme {'), /--color-([\w-]+): (#[0-9a-f]{6})/g) }
const LIGHT = colours(block(':root {'), /--([\w-]+): (#[0-9a-f]{6})/g)
const DARK = colours(block('.on-dark {'), /--([\w-]+): (#[0-9a-f]{6})/g)
const TILES = colours(types.slice(types.indexOf('const TILES'), types.indexOf('as const')), /(\w+): '(#[0-9A-F]{6})'/g)

/**
 * Each pair with the ratio it must clear: 4.5 for text, 3 for large text (24px,
 * or 19px bold) and for what is not text, such as focus rings and field borders.
 */
const roles = (name, set) =>
  ['page', 'surface'].flatMap((ground) => [
    ...['strong', 'body', 'soft', 'brand', 'danger', 'ok', 'warn'].map((role) => [set[role], set[ground], 4.5, `${name}: ${role} text on ${ground}`]),
    [set.edge, set[ground], 3, `${name}: field border on ${ground}`],
    [set.ring, set[ground], 3, `${name}: focus ring on ${ground}`],
  ])

const PAIRS = [
  ...roles('light', LIGHT),
  ...roles('dark', DARK),
  [PALETTE.plum, PALETTE.gold, 4.5, 'buy button'],
  [PALETTE.plum, PALETTE['gold-bright'], 4.5, 'buy button, hover'],
  [PALETTE.white, PALETTE.violet, 4.5, 'main button, chosen chip'],
  ['#ffffff', '#6d3397', 4.5, 'main button, hover'],
  [PALETTE.white, PALETTE.plum, 4.5, 'header, footer, sold-out badge'],
  [PALETTE.gold, PALETTE.plum, 4.5, 'current page in the header'],
  [PALETTE.gold, PALETTE.ink, 4.5, 'demo badge'],
  [LIGHT.strong, LIGHT.line, 4.5, 'text on a hovered chip'],
  [PALETTE.violet, PALETTE.lavender, 4.5, 'price on the course card'],
  [PALETTE.plum, PALETTE.lavender, 4.5, 'text on the course card'],
  [PALETTE.violet, '#f3e3f7', 4.5, 'price on the gift card'],
  [PALETTE.plum, '#f3e3f7', 4.5, 'text on the gift card'],
  ...Object.entries(TILES).flatMap(([name, tile]) => [
    [PALETTE.plum, tile, 4.5, `text on the ${name} tile`],
    [LIGHT.ring, tile, 3, `focus ring on the ${name} tile`],
  ]),
]

const srgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
}

const luminance = (hex) => {
  const [r, g, b] = srgb(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const ratio = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

let failures = 0
console.log('WCAG contrast — Lillycho palette\n')

for (const [fg, bg, need, label] of PAIRS) {
  const value = ratio(fg, bg)
  const pass = value >= need
  if (!pass) failures++
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${value.toFixed(2).padStart(5)}:1  (need ${need})  ${fg} on ${bg}  — ${label}`,
  )
}

console.log(`\n${PAIRS.length - failures}/${PAIRS.length} pairs pass.`)
if (failures) process.exitCode = 1
