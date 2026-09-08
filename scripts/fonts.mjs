/**
 * Fetches and self-hosts every webfont the site uses.
 *
 *   npm run fonts
 *
 * The audience is inside Iran, where external font CDNs are unreliable, so
 * nothing is loaded at runtime from Google Fonts or GitHub — this script pulls
 * the files once at build time into public/fonts/.
 */
import { mkdir, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = join(process.cwd(), 'public', 'fonts')

/*
 * The upstream files are named `Family[wght].woff2`. Those brackets get
 * percent-encoded in one place and left literal in another, and the browser
 * then fetches the same face twice — 235 KB of pure waste on a first visit.
 * They are saved here under bracket-free names instead.
 */

/**
 * Google Fonts decides between woff2 and legacy TTF from the user agent, and it
 * only recognises the full Chrome string — a shortened one silently downgrades
 * the whole response to unsubsetted TTF.
 */
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Variable woff2 files, plus the licence each one ships under. */
const FILES = [
  {
    name: 'Vazirmatn-Variable.woff2',
    url: 'https://raw.githubusercontent.com/rastikerdar/vazirmatn/master/fonts/webfonts/Vazirmatn%5Bwght%5D.woff2',
    licence: 'OFL-1.1 — rastikerdar/vazirmatn',
  },
  {
    name: 'Estedad-Variable.woff2',
    url: 'https://raw.githubusercontent.com/aminabedi68/Estedad/master/fonts/webfonts/Estedad%5Bwght%5D.woff2',
    licence: 'OFL-1.1 — aminabedi68/Estedad',
  },
]

/**
 * Cormorant Garamond has no single-file variable build on GitHub, so it comes
 * from the Google Fonts CSS API. The API ignores `subset=latin` and returns a
 * face per subset, so the blocks are filtered by unicode-range instead — the
 * lockup only ever sets Latin text, and shipping Cyrillic would be dead weight.
 * Asking for a weight *range* yields the variable font as a single file.
 */
const CORMORANT = {
  css: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300..700&display=swap',
  file: 'CormorantGaramond-Variable.woff2',
}

/** The basic-Latin block is the only one whose range starts at U+0000-00FF. */
const LATIN_RANGE = 'U+0000-00FF'

function latinFaces(css) {
  const out = []
  for (const block of css.split('@font-face').slice(1)) {
    const range = block.match(/unicode-range:\s*([^;]+);/)
    if (!range || !range[1].includes(LATIN_RANGE)) continue
    const url = block.match(/src:\s*url\((https:[^)]+)\)/)
    if (url) out.push({ url: url[1] })
  }
  return out
}

async function download(url, dest) {
  try {
    await access(dest)
    console.log(`   skip ${dest.split(/[\\/]/).pop()} (already present)`)
    return
  } catch {
    // Not fetched yet.
  }
  const res = await fetch(url, {
    // Google Fonts serves woff2 only to browsers that advertise support.
    headers: { 'user-agent': BROWSER_UA },
  })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  await writeFile(dest, Buffer.from(await res.arrayBuffer()))
  console.log(`   ok   ${dest.split(/[\\/]/).pop()}`)
}

async function main() {
  await mkdir(OUT, { recursive: true })

  for (const file of FILES) {
    console.log(`-> ${file.name}  (${file.licence})`)
    await download(file.url, join(OUT, file.name))
  }

  console.log('-> Cormorant Garamond (OFL-1.1 — Google Fonts, latin subset)')
  const css = await fetch(CORMORANT.css, {
    headers: { 'user-agent': BROWSER_UA },
  }).then((r) => r.text())

  const faces = latinFaces(css)
  if (faces.length !== 1) {
    throw new Error(
      `Expected one Latin face for the variable build, got ${faces.length}. The Google Fonts CSS shape may have changed.`,
    )
  }
  await download(faces[0].url, join(OUT, CORMORANT.file))

  await writeFile(
    join(OUT, 'LICENCES.txt'),
    [
      'Fonts bundled with this site, all under the SIL Open Font License 1.1:',
      '',
      ...FILES.map((f) => `  ${f.name}  —  ${f.licence}`),
      '  CormorantGaramond-Variable.woff2  —  OFL-1.1, Catharsis Fonts, via Google Fonts',
      '',
      'Regenerate with `npm run fonts`.',
      '',
    ].join('\n'),
    'utf8',
  )
  console.log('\nfonts -> public/fonts/')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
