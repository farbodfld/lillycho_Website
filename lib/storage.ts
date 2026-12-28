import 'server-only'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

/**
 * File storage for product photos and payment receipts.
 *
 * Supabase Storage when it is configured, a local folder when it is not — so a
 * fresh clone with no cloud credentials still runs, tests never touch the
 * bucket, and moving to Liara object storage later is a change to this file.
 *
 * Product photos are public. Receipts carry names, card numbers and balances:
 * they go to a separate **private** bucket, the database holds only their key,
 * and app/api/receipts/[paymentId] hands them to signed-in staff alone.
 */

const PHOTOS = process.env.SUPABASE_STORAGE_BUCKET ?? 'lillycho'
const RECEIPTS = process.env.SUPABASE_RECEIPTS_BUCKET ?? 'lillycho-receipts'

const LOCAL_PHOTOS = join(process.cwd(), 'public', 'uploads')
/** Outside public/, so the web server never serves it. */
const LOCAL_RECEIPTS = join(process.cwd(), '.uploads')

/** Vercel refuses request bodies over 4.5 MB, so this is as high as it goes. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024

export class UploadError extends Error {}

const TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  pdf: 'application/pdf',
} as const
type Kind = keyof typeof TYPES

/** What a file is by its first bytes. The browser's claim is not evidence. */
export function sniff(bytes: Buffer): Kind | null {
  const ascii = (from: number, to: number) => bytes.toString('latin1', from, to)
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'png'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12))) return 'avif'
  if (ascii(0, 5) === '%PDF-') return 'pdf'
  return null
}

function supabase() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  // The service-role key bypasses row-level security, so this client must never
  // be constructed anywhere the browser can reach.
  return createClient(url, key, { auth: { persistSession: false } })
}

/** Names are random: the original one is chosen by whoever uploads the file. */
async function store(file: File, bucket: string, localRoot: string, kinds: Kind[], hint: string) {
  if (file.size === 0) throw new UploadError('فایل خالیه.')
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('حجم فایل نباید از ۴ مگابایت بیشتر باشه.')

  const bytes = Buffer.from(await file.arrayBuffer())
  const kind = sniff(bytes)
  if (!kind || !kinds.includes(kind)) throw new UploadError(hint)

  const folder = bucket === RECEIPTS ? 'receipts' : 'products'
  const name = `${folder}/${randomUUID()}.${kind}`

  const client = supabase()
  if (client) {
    const { error } = await client.storage
      .from(bucket)
      .upload(name, bytes, { contentType: TYPES[kind], upsert: false })
    if (error) throw new Error(`Storage refused the upload: ${error.message}`)
  } else {
    await mkdir(join(localRoot, folder), { recursive: true })
    await writeFile(join(localRoot, name), bytes)
  }
  return { name, client }
}

/** Stores a product photo and returns the public URL to serve it from. */
export async function storeProductPhoto(file: File): Promise<string> {
  const { name, client } = await store(
    file,
    PHOTOS,
    LOCAL_PHOTOS,
    ['jpg', 'png', 'webp', 'avif'],
    'فقط عکس JPG، PNG، WebP یا AVIF قابل قبوله.',
  )
  return client ? client.storage.from(PHOTOS).getPublicUrl(name).data.publicUrl : `/uploads/${name}`
}

/** Stores a receipt privately and returns its key, which is not a link. */
export async function storeReceipt(file: File): Promise<string> {
  const { name } = await store(
    file,
    RECEIPTS,
    LOCAL_RECEIPTS,
    ['jpg', 'png', 'webp', 'avif', 'pdf'],
    'فقط عکس (JPG، PNG، WebP) یا PDF قابل قبوله.',
  )
  return name
}

/** Only for the staff route, after it has checked who is asking. */
export async function readReceipt(key: string) {
  const match = /^receipts\/[0-9a-f-]{36}\.(jpg|png|webp|avif|pdf)$/.exec(key)
  if (!match) return null
  const kind = match[1] as Kind

  const client = supabase()
  let bytes: Uint8Array<ArrayBuffer>
  if (client) {
    const { data, error } = await client.storage.from(RECEIPTS).download(key)
    if (error) return null
    bytes = new Uint8Array(await data.arrayBuffer())
  } else {
    const local = await readFile(join(LOCAL_RECEIPTS, key)).catch(() => null)
    if (!local) return null
    bytes = new Uint8Array(local)
  }
  return { bytes, type: TYPES[kind], isPdf: kind === 'pdf' }
}
