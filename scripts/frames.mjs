/**
 * Extracts the hero clip into two WebP frame sequences plus a manifest.
 *
 *   npm run frames
 *
 * The site scrubs these frames on a canvas rather than playing a <video>, which
 * is the only way to tie playback to scroll position frame-accurately.
 *
 * The clip is 1176x784 (~3:2 landscape), 24fps, 121 frames.
 *
 * Mobile gets its own set at every second frame. Halving the frame count rather
 * than the resolution takes the payload from 3.1 MB to 1.8 MB while keeping the
 * candy sharp on a high-DPR phone — and a scroll-scrubbed sequence follows the
 * reader's finger, so it never reads as stepped the way 12fps playback would.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, writeFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const SOURCE = join(ROOT, 'assets', 'final_here_section_video.mp4')
const HERO = join(ROOT, 'public', 'hero')

const SETS = [
  { name: 'desktop', width: 1600, quality: 82, step: 1 },
  { name: 'mobile', width: 900, quality: 80, step: 2 },
]

function probe() {
  const out = execFileSync(
    'ffprobe',
    [
      '-v', 'error', '-select_streams', 'v:0', '-count_frames',
      '-show_entries', 'stream=nb_read_frames,width,height,r_frame_rate,duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', SOURCE,
    ],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')
  return {
    width: Number(out[0]),
    height: Number(out[1]),
    fps: out[2],
    duration: Number(out[3]),
    frames: Number(out[4]),
  }
}

function extract({ name, width, quality, step }) {
  const dir = join(HERO, name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })

  // `-2` keeps the height even, which libwebp requires for yuv420p input.
  const filters =
    step > 1
      ? `select='not(mod(n\\,${step}))',scale=${width}:-2`
      : `scale=${width}:-2`

  execFileSync('ffmpeg', [
    '-y', '-v', 'error', '-i', SOURCE,
    '-vf', filters,
    // Without this, dropped frames are duplicated back in to keep 24fps.
    '-fps_mode', 'passthrough',
    '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6',
    join(dir, 'frame_%04d.webp'),
  ])

  const files = readdirSync(dir).filter((f) => f.endsWith('.webp')).sort()
  const bytes = files.reduce((sum, f) => sum + statSync(join(dir, f)).size, 0)
  return { files, bytes }
}

const meta = probe()
console.log(
  `source: ${meta.width}x${meta.height}  ${meta.fps}fps  ${meta.duration.toFixed(2)}s  ${meta.frames} frames\n`,
)

const manifest = {
  sourceWidth: meta.width,
  sourceHeight: meta.height,
  sets: {},
}

for (const set of SETS) {
  const { files, bytes } = extract(set)
  const expected = Math.ceil(meta.frames / set.step)
  const height = Math.round((set.width * meta.height) / meta.width / 2) * 2

  manifest.sets[set.name] = {
    path: `/hero/${set.name}`,
    width: set.width,
    height,
    frameCount: files.length,
    bytes,
  }

  console.log(
    `${set.name.padEnd(8)} ${String(files.length).padStart(3)} frames  ${set.width}x${height}  ${(bytes / 1024 / 1024).toFixed(2)} MB`,
  )

  if (files.length !== expected) {
    throw new Error(`${set.name}: expected ${expected} frames, wrote ${files.length}`)
  }
}

writeFileSync(join(HERO, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
console.log('\nmanifest -> public/hero/manifest.json')
