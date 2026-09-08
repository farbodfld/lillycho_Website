/**
 * Checks every colour pair the site actually uses against WCAG AA.
 *
 *   node scripts/contrast.mjs
 *
 * Exits non-zero on any failure, so it doubles as a QA gate. Pairs are declared
 * here rather than scraped from the CSS: the point is to assert the intended
 * combinations, including ones that only appear in a hover or focus state.
 */

const TOKENS = {
  // Ground, darkest to lightest. `orchid` and `lilac` are sampled straight from
  // frames of assets/final_here_section_video.mp4 so the page meets the hero
  // canvas without a seam.
  ink: '#150A20',
  plum: '#2A1240',
  orchid: '#421C59',
  violet: '#5C2A80',
  lilac: '#B98FC4',
  mauve: '#D9BCE9',
  petal: '#F8B8E1',
  blush: '#F7EDF7',
  cream: '#FCF8F4',

  // Premium accent, reserved for prices, hairlines and small marks.
  gold: '#E3BC6A',

  // Jewel accents, sampled from the candy in the same frames.
  ruby: '#E23644',
  berry: '#D03A7C',
  rose: '#F0619B',
  tangerine: '#F57A23',
  amber: '#F5A623',
  citrus: '#E8C22A',
  leaf: '#5FA318',
  teal: '#1A8D97',
  indigo: '#5A6BD4',
  grape: '#9A54C6',
  caramel: '#C98A3E',
  cocoa: '#A87450',
  coconut: '#D6C39B',
}

const JEWEL_NAMES = [
  'ruby', 'berry', 'rose', 'tangerine', 'amber', 'citrus',
  'leaf', 'teal', 'indigo', 'grape', 'caramel', 'cocoa', 'coconut',
]

/**
 * `level` is the ratio the pair must clear: 4.5 for body text, 3 for large
 * text (24px+, or 19px+ bold) and for non-text UI such as focus rings.
 */
const PAIRS = [
  // Dark cinematic sections
  ['blush', 'ink', 4.5, 'body text on the deepest ground'],
  ['blush', 'plum', 4.5, 'body text on the dark surface'],
  ['blush', 'orchid', 4.5, 'body text on the hero ground'],
  ['mauve', 'ink', 4.5, 'secondary text on the deepest ground'],
  ['mauve', 'plum', 4.5, 'secondary text on the dark surface'],
  ['mauve', 'orchid', 4.5, 'secondary text on the page ground'],
  ['blush', 'violet', 4.5, 'body text on the brand violet'],
  ['cream', 'orchid', 4.5, 'headings on the page ground'],
  ['lilac', 'ink', 4.5, 'muted text on the deepest ground'],
  ['lilac', 'plum', 4.5, 'muted text on the dark surface'],
  ['gold', 'ink', 4.5, 'price on the deepest ground'],
  ['gold', 'plum', 4.5, 'price on the dark surface'],
  ['gold', 'orchid', 4.5, 'price on the hero ground'],
  ['lilac', 'ink', 3, 'focus ring on the deepest ground'],
  ['lilac', 'plum', 3, 'focus ring on the dark surface'],
  ['lilac', 'orchid', 3, 'focus ring on the hero ground'],

  // Light sections
  ['ink', 'cream', 4.5, 'body text on the light page ground'],
  ['ink', 'blush', 4.5, 'body text on the light surface'],
  ['plum', 'cream', 4.5, 'headings on the light page ground'],
  ['violet', 'cream', 4.5, 'links on the light page ground'],
  ['violet', 'blush', 4.5, 'links on the light surface'],
  ['violet', 'cream', 3, 'focus ring on the light page ground'],

  // Buttons: primary is violet-filled, so check the label on it.
  ['cream', 'violet', 4.5, 'primary button label'],
  ['ink', 'gold', 4.5, 'label on a gold mark'],

  // Jewel accents are used as large text and as non-text marks on dark ground.
  // Both dark grounds are checked: sections alternate between them.
  ...JEWEL_NAMES.flatMap((jewel) => [
    [jewel, 'ink', 3, `${jewel} accent mark on the deepest ground`],
    [jewel, 'plum', 3, `${jewel} accent mark on the dark surface`],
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
  const value = ratio(TOKENS[fg], TOKENS[bg])
  const pass = value >= need
  if (!pass) failures++
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${value.toFixed(2).padStart(5)}:1  (need ${need})  ${fg} on ${bg}  — ${label}`,
  )
}

console.log(`\n${PAIRS.length - failures}/${PAIRS.length} pairs pass.`)
if (failures) process.exitCode = 1
