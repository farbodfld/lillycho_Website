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
  await mkdir(OUT, { recursive: true })

  for (const file of FILES) {
    console.log(`-> ${file.name}  (${file.licence})`)
    await download(file.url, join(OUT, file.name))
  }

  await writeFile(
    join(OUT, 'LICENCES.txt'),
    [
      'Fonts bundled with this site, all under the SIL Open Font License 1.1:',
      '',
      ...FILES.map((f) => `  ${f.name}  —  ${f.licence}`),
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
