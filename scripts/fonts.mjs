/**
 * Fetches every webfont the site uses and cuts it down to what is shown.
 *
 *   npm run fonts      needs Python with fonttools and brotli
 *
 * The audience is inside Iran, where external font CDNs are unreliable, so
 * nothing is loaded at runtime from Google Fonts or GitHub. The full files stay
 * in assets/fonts/, which is not in the repository; the site serves the small
 * ones in public/fonts/.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'

const FULL = join(process.cwd(), 'assets', 'fonts')
const OUT = join(process.cwd(), 'public', 'fonts')

/*
 * The upstream files are named `Family[wght].woff2`. Those brackets get
 * percent-encoded in one place and left literal in another, and the browser
 * then fetches the same face twice — 235 KB of pure waste on a first visit.
 * They are saved here under bracket-free names instead.
 */

/** Variable woff2 files, the weights the site uses, and the licence each one ships under. */
const FILES = [
  {
    name: 'Vazirmatn',
    weight: '400:700',
    url: 'https://raw.githubusercontent.com/rastikerdar/vazirmatn/master/fonts/webfonts/Vazirmatn%5Bwght%5D.woff2',
    licence: 'OFL-1.1 — rastikerdar/vazirmatn',
  },
  {
    name: 'Estedad',
    weight: '800',
    url: 'https://raw.githubusercontent.com/aminabedi68/Estedad/master/fonts/webfonts/Estedad%5Bwght%5D.woff2',
    licence: 'OFL-1.1 — aminabedi68/Estedad',
  },
]

async function download(url, dest) {
  try {
    await access(dest)
    console.log(`   skip ${dest.split(/[\\/]/).pop()} (already present)`)
    return
  } catch {
    // Not fetched yet.
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  await writeFile(dest, Buffer.from(await res.arrayBuffer()))
  console.log(`   ok   ${dest.split(/[\\/]/).pop()}`)
}

async function main() {
  await mkdir(FULL, { recursive: true })
  await mkdir(OUT, { recursive: true })

  for (const file of FILES) {
    console.log(`-> ${file.name}  (${file.licence})`)
    const full = join(FULL, `${file.name}-Variable.woff2`)
    await download(file.url, full)
    execFileSync('python', ['scripts/fonts.py', full, join(OUT, `${file.name}.woff2`), file.weight], { stdio: 'inherit' })
  }

  await writeFile(
    join(OUT, 'LICENCES.txt'),
    [
      'Fonts bundled with this site, all under the SIL Open Font License 1.1.',
      'Only the characters and weights this site shows are in them:',
      '',
      ...FILES.map((f) => `  ${f.name}.woff2  —  ${f.licence}`),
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
