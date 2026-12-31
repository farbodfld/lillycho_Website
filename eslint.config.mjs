import next from 'eslint-config-next'

/** eslint-config-next 16 ships a flat config array, so no compat bridge is needed. */
const config = [
  { ignores: [
      '.next/**',
      '.next-test/**',
      '.next-seo/**',
      'node_modules/**',
      'out/**',
      // Build tooling, not shipped code; it logs to the terminal by design.
      'scripts/**',
      'prisma/seed.ts',
      '.tmp-*/**',
      'data/products.ts',
    ],
  },
  ...next,
  {
    rules: {
      // The site ships no debug logging; the order stub logs deliberately.
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
    },
  },
  {
    // What serves customers cannot even name what serves staff.
    files: ['lib/ai/*.ts', 'lib/ai/window/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/ai/owner', '**/ai/owner/**', '**/lib/admin/**'], message: 'This belongs to staff.' }] }],
    },
  },
]

export default config
