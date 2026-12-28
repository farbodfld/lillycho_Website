import 'server-only'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { connectionFor } from '@/lib/db-connection.mjs'

/**
 * The Prisma client.
 *
 * Two things here are load-bearing on a serverless host.
 *
 * It connects through **Supavisor in transaction mode** (`DATABASE_URL`, port
 * 6543, `?pgbouncer=true`), because every serverless invocation opens its own
 * connection and Postgres runs out of them long before the traffic justifies
 * it. Migrations deliberately use a different, direct URL — see prisma.config.ts.
 *
 * And it is cached on `globalThis` in development, because Next's hot reload
 * re-evaluates this module on every edit and would otherwise leak a connection
 * pool per edit until the database refuses new ones.
 */

/**
 * The Postgres schema every query goes to: `?schema=` on the connection
 * string, the same parameter the Prisma CLI reads. Absent means `public`. The
 * test runner sets `test`. The driver adapter ignores the parameter in the URL,
 * so it has to be handed over explicitly.
 */
export const dbSchema = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? '').searchParams.get('schema') ?? 'public'
  } catch {
    return 'public'
  }
})()

const createClient = () => {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
  }

  return new PrismaClient({
    adapter: new PrismaPg(
      {
        ...connectionFor(connectionString),
        // One instance serves several requests at once, but the pooler is shared
        // by all instances. Idle connections are given back before it is frozen.
        max: 5,
        idleTimeoutMillis: 10_000,
      },
      { schema: dbSchema },
    ),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> }

export const db = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
