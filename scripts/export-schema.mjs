/**
 * Writes every table of a schema to one JSON file per table, before a migration
 * touches it. Only reads the database.
 *
 *   node scripts/export-schema.mjs            # the public schema
 *   node scripts/export-schema.mjs test
 *
 * The files hold customers' names, phones and addresses. The folder is
 * git-ignored; delete it when it is no longer needed.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import dotenv from 'dotenv'
import pg from 'pg'

const schema = process.argv[2] ?? 'public'
const url = new URL(process.env.DIRECT_URL ?? dotenv.config({ quiet: true }).parsed?.DIRECT_URL ?? '')
url.search = ''
const db = new pg.Client({ connectionString: url.href })
await db.connect()
try {
  // One snapshot of all tables, in which nothing can be written.
  await db.query('begin transaction isolation level repeatable read read only')
  const { rows: tables } = await db.query(
    'select tablename from pg_tables where schemaname = $1 order by 1',
    [schema],
  )
  if (tables.length === 0) throw new Error(`Schema "${schema}" has no tables.`)

  const folder = join('.db-exports', `${schema}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
  await mkdir(folder, { recursive: true })
  let total = 0
  for (const { tablename } of tables) {
    const { rows } = await db.query(
      `select coalesce(json_agg(t), '[]')::text as data, count(*)::int as n from ${pg.escapeIdentifier(schema)}.${pg.escapeIdentifier(tablename)} t`,
    )
    await writeFile(join(folder, `${tablename}.json`), rows[0].data)
    total += rows[0].n
  }
  console.log(`${tables.length} tables, ${total} rows written to ${folder}`)
} finally {
  await db.end()
}
