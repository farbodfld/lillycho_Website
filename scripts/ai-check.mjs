/**
 * Asks the real model the 30 sentences in tests/ai-check/cases.ts and scores
 * what it did. By hand only, never in the normal tests: one run takes about 70
 * of the 220 free requests a day, which the live shop shares.
 *
 *   npm run ai:check              all
 *   npm run ai:check -- C1 O9     only these
 *
 * Works in the `test` schema, which it empties and fills again. The products
 * are the shop's; the customers and orders are made up.
 */
import { spawnSync } from 'node:child_process'
import dotenv from 'dotenv'
import pg from 'pg'
import { connectionFor } from '../lib/db-connection.mjs'
import { assertTestEnv, recreateTestSchema, testEnv } from './lib/test-db.mjs'

const real = { ...dotenv.config({ quiet: true }).parsed, ...process.env }
const env = { ...testEnv(), AI_CHECK_ONLY: process.argv.slice(2).join(' ') }
for (const name of ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL']) {
  if (!real[name]) throw new Error(`${name} is not set in .env.`)
  env[name] = real[name]
}
assertTestEnv(env)
// Vitest loads itself twice when the drive letter differs in case (c: and C:).
const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const db = new pg.Client(connectionFor(env.DIRECT_URL))
await db.connect()
await recreateTestSchema(db)
await db.end()

for (const command of ['npx prisma migrate deploy', 'npx tsx prisma/seed.ts']) {
  const { status, stdout, stderr } = spawnSync(command, { shell: true, cwd, env, encoding: 'utf8' })
  if (status) throw new Error(`${command}\n${stdout}\n${stderr}`)
}
const { status } = spawnSync('npx vitest run --config vitest.ai.config.mts', { shell: true, cwd, env, stdio: 'inherit' })
process.exitCode = status ?? 1
