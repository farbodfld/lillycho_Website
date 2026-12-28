import 'server-only'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

/**
 * File storage for product photos and payment receipts.
 *
 * Two drivers behind one function. Supabase Storage when it is configured,
 * the local `public/uploads` folder when it is not — so a fresh clone with no
 * cloud credentials still runs, and moving to Liara object storage later is a
 * change to this file alone.
 *
 * Supabase Storage is used rather than Vercel Blob because the free Blob tier
 * allows roughly a thousand writes a month, and receipt uploads would eat that.
 */

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'lillycho'

/** 5 MB. A phone photo of a bank receipt is well under this. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf'])

export class UploadError extends Error {}

function supabase() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  // The service-role key bypasses row-level security, so this client must never
  // be constructed anywhere the browser can reach.
  return createClient(url, key, { auth: { persistSession: false } })
}

function extensionFor(type: string): string {
  if (type === 'application/pdf') return 'pdf'
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/avif') return 'avif'
  return 'jpg'
}

/**
 * Stores one file and returns the URL to serve it from.
 *
 * `folder` groups uploads — `receipts` or `products`. Names are random: the
 * original filename is attacker-controlled and a receipt called
 * `../../etc/passwd.jpg` is not a path anybody should be constructing.
 */
export async function uploadFile(file: File, folder: 'receipts' | 'products'): Promise<string> {
  if (file.size === 0) throw new UploadError('فایل خالیه.')
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('حجم فایل نباید از ۵ مگابایت بیشتر باشه.')
  if (!ALLOWED.has(file.type)) {
    throw new UploadError('فقط عکس (JPG، PNG، WebP) یا PDF قابل قبوله.')
  }

  const name = `${folder}/${randomUUID()}.${extensionFor(file.type)}`
  const bytes = Buffer.from(await file.arrayBuffer())

  const client = supabase()
  if (client) {
    const { error } = await client.storage
      .from(BUCKET)
      .upload(name, bytes, { contentType: file.type, upsert: false })
    if (error) throw new UploadError(`آپلود انجام نشد: ${error.message}`)

    const { data } = client.storage.from(BUCKET).getPublicUrl(name)
    return data.publicUrl
  }

  // Development fallback.
  const dir = join(process.cwd(), 'public', 'uploads', folder)
  await mkdir(dir, { recursive: true })
  await writeFile(join(process.cwd(), 'public', 'uploads', name), bytes)
  return `/uploads/${name}`
}
