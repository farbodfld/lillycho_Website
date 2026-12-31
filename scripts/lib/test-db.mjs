/**
 * The one guard between the tests and real data.
 *
 * The tests share a database with the demo, in a separate Postgres schema
 * called `test`. Everything that writes test data — the runner, Vitest, the
 * flow scripts — gets its environment or its connection from here, and both
 * refuse to continue unless the target schema is exactly `test`.
 */
import dotenv from 'dotenv'
import pg from 'pg'
import { connectionFor } from '../../lib/db-connection.mjs'

export const TEST_SCHEMA = 'test'
export const TEST_PORT = 3100

const schemaOf = (url) => new URL(url).searchParams.get('schema') ?? 'public'

function withTestSchema(url) {
  const next = new URL(url)
  next.searchParams.set('schema', TEST_SCHEMA)
  return next.toString()
}

/**
 * The environment for every test process: the connection from `.env` pointed at
 * the `test` schema, and nothing that can reach the outside world. Empty
 * strings count as set, so neither dotenv nor Next.js refills them from `.env`.
 */
export function testEnv() {
  const file = dotenv.config({ quiet: true }).parsed ?? {}
  const direct = process.env.DIRECT_URL ?? file.DIRECT_URL
  const pooled = process.env.DATABASE_URL ?? file.DATABASE_URL
  if (!direct || !pooled) throw new Error('DATABASE_URL and DIRECT_URL must be set in .env.')
  return {
    ...process.env,
    DATABASE_URL: withTestSchema(pooled),
    DIRECT_URL: withTestSchema(direct),
    BETTER_AUTH_URL: `http://localhost:${TEST_PORT}`,
    BASE_URL: `http://localhost:${TEST_PORT}`,
    NEXT_DIST_DIR: '.next-test',
    // Uploads go to a local folder, never to the Supabase bucket.
    SUPABASE_URL: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    // No email, no real gateway. APP_ENV=demo also lets the mock one run; the
    // server that uses it is started separately, in test-all.mjs.
    APP_ENV: 'demo',
    OWNER_EMAIL: 'owner@lillycho.test',
    RESEND_API_KEY: '',
    // Never the real model. The tests that need one start a stand-in.
    AI_BASE_URL: '',
    AI_API_KEY: '',
    AI_MODEL: '',
    PAYMENT_DRIVER: 'card_to_card',
    ZARINPAL_MERCHANT_ID: '',
    // Google is stood in for; codes show on the page for these numbers.
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_SIGN_IN: '',
    DEMO_PHONE_NUMBERS: '09000000001, 09000000002, 09000000003',
  }
}

/** Empties the `test` schema through an open connection. Migrate and seed it next. */
export async function recreateTestSchema(db) {
  await db.query(`drop schema if exists "${TEST_SCHEMA}" cascade`)
  await db.query(`create schema "${TEST_SCHEMA}"`)
}

/** Throws unless this process is pointed at the test schema. */
export function assertTestEnv(env = process.env) {
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const schema = env[key] ? schemaOf(env[key]) : '(unset)'
    if (schema !== TEST_SCHEMA) {
      throw new Error(
        `Refusing to run: ${key} targets schema "${schema}", not "${TEST_SCHEMA}". Use npm run test:all.`,
      )
    }
  }
}

/** A plain connection whose unqualified table names resolve inside `test` only. */
export async function connectTestDb() {
  assertTestEnv()
  const db = new pg.Client({
    ...connectionFor(process.env.DIRECT_URL),
    options: `-c search_path=${TEST_SCHEMA}`,
  })
  await db.connect()
  const { rows } = await db.query('show search_path')
  if (rows[0].search_path !== TEST_SCHEMA) {
    await db.end()
    throw new Error(`Refusing to run: search_path is "${rows[0].search_path}".`)
  }
  return db
}
