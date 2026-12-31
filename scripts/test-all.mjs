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
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import { connectionFor } from '../lib/db-connection.mjs'
import { startModelStub } from './lib/model-stub.mjs'
import { TEST_PORT, assertTestEnv, recreateTestSchema, testEnv } from './lib/test-db.mjs'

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
function run(label, command, extra = {}) {
  const from = Date.now()
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, cwd, env: { ...env, ...extra } })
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

const admin = new pg.Client(connectionFor(env.DIRECT_URL))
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

/** Starts the built site and waits until it answers. */
const servers = []
const model = await startModelStub()
async function serve(port, extra = {}) {
  const url = `http://localhost:${port}`
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], {
    cwd,
    env: { ...env, BETTER_AUTH_URL: url, ...extra },
  })
  const server = { child, log: '' }
  servers.push(server)
  child.stdout.on('data', (chunk) => (server.log += chunk))
  child.stderr.on('data', (chunk) => (server.log += chunk))
  for (let i = 0; ; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return url
    if (i > 60) throw new Error(`the test server on ${port} did not start\n${server.log}`)
    await new Promise((r) => setTimeout(r, 500))
  }
}

try {
  const before = await fingerprintPublic()

  await recreateTestSchema(admin)
  if (!(await run('migrate', 'npx prisma migrate deploy'))) throw new Error('migrations failed')
  if (!(await run('seed', 'npx tsx prisma/seed.ts'))) throw new Error('seed failed')

  // The build prerenders the catalogue, so it has to finish before the server
  // tests start making products of their own.
  const built = wantFlows ? await run('build', 'npx next build') : true
  // The demo keeps search engines away, so what they will see is built as the
  // real shop would be.
  const real = { APP_ENV: 'production', DEMO_PHONE_NUMBERS: '', NEXT_DIST_DIR: '.next-seo', BETTER_AUTH_URL: `http://localhost:${TEST_PORT + 2}` }
  const builtReal = wantFlows ? await run('build as the real shop', 'npx next build', real) : true
  if (wantUnit) await run('server logic', 'npx vitest run')

  if (wantFlows && built) {
    // The same build twice: paying card to card, and through the mock gateway
    // with Google sign-in switched off.
    const [, demoUrl, realUrl] = await Promise.all([serve(TEST_PORT), serve(TEST_PORT + 1, { PAYMENT_DRIVER: 'mock', GOOGLE_SIGN_IN: 'off', ...model.env }), builtReal && serve(TEST_PORT + 2, real)])

    // The staff flow walks the first-run setup, which only exists while there
    // is no staff account, so nothing that creates one may run beside it.
    // The long responsive pass only looks at public pages, so it runs beside all.
    // Prices and stock have to hold still while the feed is compared with them.
    if (builtReal) await run('search engines and old addresses', 'node scripts/flows-seo.mjs', { REAL_URL: realUrl })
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
          run('demo flows', 'node scripts/flows-demo.mjs', { DEMO_URL: demoUrl }),
          run('hero film', 'node scripts/flows-hero.mjs'),
          run('home page and photos in the panel', 'node scripts/flows-home.mjs'),
          run('the panel on a phone', 'node scripts/flows-admin.mjs'),
          run('a purchase by keyboard', 'node scripts/flows-keyboard.mjs', { DEMO_URL: demoUrl }),
          run('the AI in the settings', 'node scripts/flows-ai.mjs', { DEMO_URL: demoUrl }),
          run('sign-in flows', 'node scripts/flows-signin.mjs', { DEMO_URL: demoUrl }),
        ]),
      ),
    ])
    const errors = servers.map((server) => server.log).join('\n').split('\n').filter((line) => /error/i.test(line))
    if (errors.length) console.log(`\n=== server log, error lines\n${errors.slice(0, 20).join('\n')}`)
  }

  // Last, because it empties what the others left.
  await run('demo reset', 'node scripts/flows-reset.mjs', { DB_EXPORT_DIR: join(tmpdir(), 'lillycho-test-exports') })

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
  for (const { child } of servers) child.kill()
  await model.stop()
  await admin.end()
}

console.log(`\n${failed.length ? `FAILED: ${failed.join(', ')}` : 'All checks pass.'} (${seconds(started)})`)
process.exitCode = failed.length ? 1 : 0
