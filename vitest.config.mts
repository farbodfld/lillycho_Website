import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Server logic only, against the `test` schema. Run through `npm test`. */
export default defineConfig({
  resolve: {
    alias: { '@': at('.'), 'server-only': at('./tests/empty.ts') },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // So that the cookies it sets go through the stand-in in tests/setup.ts.
    server: { deps: { inline: [/better-auth/] } },
    // Every query crosses the internet to Supabase.
    testTimeout: 40_000,
    hookTimeout: 40_000,
  },
})
