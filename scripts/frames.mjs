/**
 * Turns the two hero films into the frames the home page scrubs through.
 *
 *   npm run frames
 *
 * Put the films at assets/hero/hero-wide.mp4 and hero-tall.mp4 and run this;
 * nothing else has to change. It needs ffmpeg.
 *
 * AVIF for both sets. Against WebP at the same likeness to the film (SSIM 0.98)
 * it is about 28% smaller, and decodes in the same time: 5 ms a frame for the
 * tall set and 7 ms for the wide one, off the main thread.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

/**
 * `start` and `end`, in seconds, cut off the still ending. The table this prints
 * shows how much changes from frame to frame: end a little after the candies
 * have landed. Every nth frame is used, so that at most `maxFrames` are left.
 */
const FILMS = [
  { name: 'wide', width: 1600, start: 0, end: 3.75, maxFrames: 90, maxBytes: 3_000_000, quality: 42 },
  { name: 'tall', width: 720, start: 0, end: 4.3, maxFrames: 60, maxBytes: 1_200_000, quality: 42 },
]

const OUT = join(process.cwd(), 'public', 'hero')
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 })

function probe(file) {
  const { streams: [stream] } = JSON.parse(
    run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_streams', '-of', 'json', file]),
  )
  const [a, b] = stream.r_frame_rate.split('/').map(Number)
  return { width: stream.width, height: stream.height, fps: a / b }
}

/** Mean change in brightness between neighbouring frames, averaged per quarter second. */
function showChange(file, fps) {
  const out = run('ffmpeg', [
    '-v', 'error', '-i', file,
    '-vf', 'scale=320:-2,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-',
    '-f', 'null', '-',
  ])
  const change = [...out.matchAll(/YAVG=([\d.]+)/g)].map((match) => Number(match[1]))
  const size = Math.round(fps / 4)
  const quarters = []
  for (let i = 0; i < change.length; i += size) {
    const part = change.slice(i, i + size)
    quarters.push(`${(i / fps).toFixed(2)}s ${(part.reduce((a, b) => a + b) / part.length).toFixed(1)}`)
  }
  console.log(`  change: ${quarters.join('  ')}`)
}

const files = new Map()
const add = (data, extension) => {
  const name = `${createHash('sha256').update(data).digest('hex').slice(0, 10)}.${extension}`
  files.set(name, data)
  return name
}

const manifest = {}
for (const film of FILMS) {
  const source = join(process.cwd(), 'assets', 'hero', `hero-${film.name}.mp4`)
  const { width, height, fps } = probe(source)
  // Enlarging adds weight and no detail.
  const target = Math.min(film.width, width)
  const first = Math.round(film.start * fps)
  const last = Math.round(film.end * fps) - 1
  const step = Math.ceil((last - first + 1) / film.maxFrames)
  console.log(`${film.name}: ${width}x${height}, ${fps} fps, frames ${first}-${last}, every ${step}`)
  showChange(source, fps)

  const temp = mkdtempSync(join(tmpdir(), 'hero-'))
  try {
    run('ffmpeg', [
      '-v', 'error', '-i', source,
      '-vf', `select='between(n,${first},${last})*not(mod(n-${first},${step}))'`,
      '-fps_mode', 'passthrough', join(temp, '%04d.png'),
    ])
    const stills = readdirSync(temp).sort().map((name) => join(temp, name))
    const images = await Promise.all(
      stills.map((still) =>
        sharp(still).resize(target).avif({ quality: film.quality, effort: 6, chromaSubsampling: '4:2:0' }).toBuffer(),
      ),
    )
    const bytes = images.reduce((sum, image) => sum + image.length, 0)
    if (images.length > film.maxFrames || bytes > film.maxBytes) {
      throw new Error(`${film.name}: ${images.length} frames, ${kb(bytes)} is over the limit. Lower its quality or end it sooner.`)
    }

    const size = await sharp(images[0]).metadata()
    // Where the film ends, the next section takes over its colour.
    const { data: edge } = await sharp(stills.at(-1))
      .extract({ left: 0, top: Math.round(height * 0.97), width, height: Math.floor(height * 0.03) })
      .resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    manifest[film.name] = {
      width: size.width,
      height: size.height,
      bytes,
      edge: `rgb(${[...edge].join(' ')})`,
      // For browsers without AVIF, which show this and no film.
      fallback: add(await sharp(stills[0]).resize(target).webp({ quality: 60, effort: 6 }).toBuffer(), 'webp'),
      frames: images.map((image) => add(image, 'avif')),
    }
    console.log(`  ${images.length} frames of ${size.width}x${size.height}, ${kb(bytes)} in all, first ${kb(images[0].length)}\n`)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

// Only once both sets are good is the old one replaced.
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const [name, data] of files) writeFileSync(join(OUT, name), data)
writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
console.log(`${files.size} files -> public/hero`)
