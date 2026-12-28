/**
 * Saves every table before a migration touches it. Only reads the database.
 *
 *   npm run db:export            # the public schema
 *   npm run db:export -- test
 *
 * The files go to ~/lillycho-backups/db-exports, or DB_EXPORT_DIR. They hold
 * customers' details; delete them when they are no longer needed.
 */
import 'dotenv/config'
import pg from 'pg'
import { connectionFor } from '../lib/db-connection.mjs'
import { exportSchema } from './lib/export.mjs'

const db = new pg.Client(connectionFor(process.env.DIRECT_URL ?? ''))
await db.connect()
try {
  const { folder, tables, rows } = await exportSchema(db, process.argv[2] ?? 'public')
  console.log(`${tables} tables, ${rows} rows written to ${folder}`)
} finally {
  await db.end()
}
