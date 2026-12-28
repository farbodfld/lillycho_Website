import 'dotenv/config'
import { defineConfig, env } from 'prisma/config'

/**
 * Prisma CLI configuration.
 *
 * Migrations and introspection must use the **direct** connection on port 5432.
 * Supabase's transaction-mode pooler (port 6543) multiplexes statements across
 * backends, which breaks the advisory locks and prepared statements migrations
 * rely on. The application itself uses the pooled URL — see lib/db.ts.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DIRECT_URL'),
  },
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
})
