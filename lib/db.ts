import 'server-only'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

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

const createClient = () => {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> }

export const db = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
