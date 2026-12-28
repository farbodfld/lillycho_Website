/**
 * One-off: make sure the two Supabase Storage buckets exist.
 * Run with `npx tsx scripts/storage-setup.ts`. Safe to run again.
 *
 * Product photos are public. Receipts are private: only the server can read
 * them, and it hands them to signed-in staff (app/api/receipts). The last step
 * proves that with a throwaway file.
 */
import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

async function main() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.')
  const { storage } = createClient(url, key, { auth: { persistSession: false } })

  const photos = process.env.SUPABASE_STORAGE_BUCKET ?? 'lillycho'
  const receipts = process.env.SUPABASE_RECEIPTS_BUCKET ?? 'lillycho-receipts'
  for (const [name, isPublic, allowedMimeTypes] of [
    [photos, true, IMAGES],
    [receipts, false, [...IMAGES, 'application/pdf']],
  ] as const) {
    const { data: existing } = await storage.getBucket(name)
    if (!existing) {
      const { error } = await storage.createBucket(name, {
        public: isPublic,
        fileSizeLimit: 4 * 1024 * 1024,
        allowedMimeTypes: [...allowedMimeTypes],
      })
      if (error) throw error
    } else if (existing.public !== isPublic) {
      const { error } = await storage.updateBucket(name, { public: isPublic })
      if (error) throw error
    }
    console.log(`bucket "${name}": ${isPublic ? 'public' : 'private'}, ${existing ? 'already there' : 'created'}`)
  }

  const name = `check/${randomUUID()}.pdf`
  const bucket = storage.from(receipts)
  const { error } = await bucket.upload(name, Buffer.from('%PDF-1.4 check'), {
    contentType: 'application/pdf',
  })
  if (error) throw error
  try {
    const { data } = await bucket.download(name)
    const open = await fetch(bucket.getPublicUrl(name).data.publicUrl)
    if (!data || open.ok) throw new Error('The receipts bucket is not private. Do not use it.')
    console.log(`receipts: the server can read a file, its public address answers ${open.status}`)
  } finally {
    await bucket.remove([name])
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
