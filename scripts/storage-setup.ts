/**
 * One-off: make sure the Supabase Storage bucket exists and is public.
 * Run with `npx tsx scripts/storage-setup.ts`. Safe to run again.
 *
 * Public means "readable by URL". File names are random, so a receipt URL is
 * unguessable, but anyone holding the link can open it.
 */
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

async function main() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'lillycho'
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.')

  const supabase = createClient(url, key, { auth: { persistSession: false } })
  const { data: existing } = await supabase.storage.getBucket(bucket)

  if (existing) {
    console.log(`bucket "${bucket}" exists (public: ${existing.public})`)
    if (!existing.public) {
      const { error } = await supabase.storage.updateBucket(bucket, { public: true })
      if (error) throw error
      console.log('  → made public')
    }
    return
  }

  const { error } = await supabase.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf'],
  })
  if (error) throw error
  console.log(`bucket "${bucket}" created`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
