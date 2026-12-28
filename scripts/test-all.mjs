/**
 * Every check that needs a database, with one command and no setup.
 *
 *   npm run test:all            everything
 *   npm run test:all -- unit    only the server-logic tests
 *   npm run test:all -- flows   only the browser flows
 *
 * Recreates the `test` schema, migrates and seeds it, then runs Vitest beside
 * the production build, and the flow scripts against that build. Suites that do
 * not touch each other's data run at the same time.
 *
 * The `public` schema is fingerprinted (row count and content hash per table)
 * before and after; any difference fails the run.
 */
import { spawn } from 'node:child_process'
import pg from 'pg'
import { TEST_PORT, TEST_SCHEMA, assertTestEnv, testEnv } from './lib/test-db.mjs'

const only = process.argv[2]
const wantUnit = !only || only === 'unit'
const wantFlows = !only || only === 'flows'
const env = testEnv()
assertTestEnv(env)

// Vitest loads itself twice when the drive letter differs in case (c: and C:).
const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const started = Date.now()
const seconds = (from) => `${((Date.now() - from) / 1000).toFixed(0)}s`
const failed = []

/** Runs one command; its output is printed in one piece when it finishes. */
function run(label, command) {
  const from = Date.now()
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, cwd, env })
    let out = ''
    child.stdout.on('data', (chunk) => (out += chunk))
    child.stderr.on('data', (chunk) => (out += chunk))
    child.on('close', (code) => {
      console.log(`\n=== ${label}: ${code === 0 ? 'ok' : `FAILED (${code})`} in ${seconds(from)}`)
      console.log(out.trim())
      if (code !== 0) failed.push(label)
      resolve(code === 0)
    })
  })
}

const admin = new pg.Client({ connectionString: env.DIRECT_URL })
await admin.connect()

async function fingerprintPublic() {
  const { rows } = await admin.query(
    `select tablename from pg_tables where schemaname = 'public' order by tablename`,
  )
  const print = {}
  for (const { tablename } of rows) {
    const { rows: [row] } = await admin.query(
      `select count(*)::int as rows, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as hash
       from public."${tablename}" t`,
    )
    print[tablename] = `${row.rows} ${row.hash}`
  }
  return print
}

let server
try {
  const before = await fingerprintPublic()

  await admin.query(`drop schema if exists "${TEST_SCHEMA}" cascade`)
  await admin.query(`create schema "${TEST_SCHEMA}"`)
  if (!(await run('migrate', 'npx prisma migrate deploy'))) throw new Error('migrations failed')
  if (!(await run('seed', 'npx tsx prisma/seed.ts'))) throw new Error('seed failed')

  // The build prerenders the catalogue, so it has to finish before the server
  // tests start making products of their own.
  const built = wantFlows ? await run('build', 'npx next build') : true
  if (wantUnit) await run('server logic', 'npx vitest run')

  if (wantFlows && built) {
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(TEST_PORT)], { cwd, env })
    let log = ''
    server.stdout.on('data', (chunk) => (log += chunk))
    server.stderr.on('data', (chunk) => (log += chunk))
    for (let i = 0; ; i++) {
      if (await fetch(env.BASE_URL).then((r) => r.ok, () => false)) break
      if (i > 60) throw new Error(`the test server did not start\n${log}`)
      await new Promise((r) => setTimeout(r, 500))
    }

    // The staff flow walks the first-run setup, which only exists while there
    // is no staff account, so nothing that creates one may run beside it.
    // The long responsive pass only looks at public pages, so it runs beside all.
    await Promise.all([
      run('responsive, public pages', 'node scripts/responsive.mjs'),
      Promise.all([
        run('staff flows', 'node scripts/flows-staff.mjs'),
        run('cart and form flows', 'node scripts/flows.mjs'),
      ]).then(() =>
        Promise.all([
          run('commerce flows', 'node scripts/flows-commerce.mjs'),
          run('security flows', 'node scripts/flows-security.mjs'),
          run('responsive, signed-in pages', 'node scripts/responsive-auth.mjs'),
        ]),
      ),
    ])
    const errors = log.split('\n').filter((line) => /error/i.test(line))
    if (errors.length) console.log(`\n=== server log, error lines\n${errors.slice(0, 20).join('\n')}`)
  }

  const after = await fingerprintPublic()
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (table) => before[table] !== after[table],
  )
  const rows = Object.values(before).reduce((sum, value) => sum + Number(value.split(' ')[0]), 0)
  console.log(
    changed.length
      ? `\n=== public schema CHANGED: ${changed.map((t) => `${t} (${before[t]} -> ${after[t]})`).join(', ')}`
      : `\n=== public schema untouched: ${Object.keys(before).length} tables, ${rows} rows, same counts and content`,
  )
  if (changed.length) failed.push('public schema changed')
} catch (error) {
  console.error(error)
  failed.push(String(error?.message ?? error))
} finally {
  server?.kill()
  await admin.end()
}

console.log(`\n${failed.length ? `FAILED: ${failed.join(', ')}` : 'All checks pass.'} (${seconds(started)})`)
process.exitCode = failed.length ? 1 : 0
