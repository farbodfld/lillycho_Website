import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, relative, isAbsolute } from 'node:path'
import pg from 'pg'

/**
 * Exports hold customers' names, phones and addresses, so they go outside the
 * project, whose folder may be synced to a cloud drive. DB_EXPORT_DIR changes
 * the place, but not to somewhere inside the project.
 */
export function exportRoot() {
  const root = process.env.DB_EXPORT_DIR || join(homedir(), 'lillycho-backups', 'db-exports')
  const inside = (folder) => {
    const path = relative(folder, root)
    return !path.startsWith('..') && !isAbsolute(path)
  }
  const synced = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial]
  if ([process.cwd(), ...synced.filter(Boolean)].some(inside)) {
    throw new Error(`Refusing to export customer data into ${root}: it is in the project or in OneDrive.`)
  }
  return root
}

/** Writes every table of a schema to one JSON file each. Only reads the database. */
export async function exportSchema(db, schema) {
  const root = exportRoot()
  // One snapshot of all tables, in which nothing can be written.
  await db.query('begin transaction isolation level repeatable read read only')
  try {
    const { rows: tables } = await db.query(
      'select tablename from pg_tables where schemaname = $1 order by 1',
      [schema],
    )
    if (tables.length === 0) throw new Error(`Schema "${schema}" has no tables.`)

    const folder = join(root, `${schema}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
    await mkdir(folder, { recursive: true })
    let total = 0
    for (const { tablename } of tables) {
      const { rows } = await db.query(
        `select coalesce(json_agg(t), '[]')::text as data, count(*)::int as n from ${pg.escapeIdentifier(schema)}.${pg.escapeIdentifier(tablename)} t`,
      )
      await writeFile(join(folder, `${tablename}.json`), rows[0].data)
      total += rows[0].n
    }
    return { folder, tables: tables.length, rows: total }
  } finally {
    await db.query('rollback')
  }
}
