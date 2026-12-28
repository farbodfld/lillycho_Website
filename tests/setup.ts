import { vi } from 'vitest'
import { assertTestEnv } from '../scripts/lib/test-db.mjs'
import { afterQueue, current } from './context'

assertTestEnv()

/*
  The Next.js request APIs, backed by the context a test runs in. Everything
  below them — auth, Prisma, the actions — is the real thing.
*/
const requestApis = vi.hoisted(() => async () => {
  const { current } = await import('./context')
  return {
    cookies: async () => {
      const { cookies } = current()
      return {
        get: (name: string) =>
          cookies.has(name) ? { name, value: cookies.get(name) as string } : undefined,
        getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        has: (name: string) => cookies.has(name),
        set: (name: string, value: string) => void cookies.set(name, value),
        delete: (name: string) => void cookies.delete(name),
      }
    },
    headers: async () => {
      const { cookies, ip } = current()
      return new Headers({
        cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        'x-forwarded-for': ip,
      })
    },
  }
})
vi.mock('next/headers', requestApis)
// The same module, as Better Auth spells it.
vi.mock('next/headers.js', requestApis)

vi.mock('next/cache', () => ({
  revalidatePath: (path: string) => void current().revalidated.push(path),
  revalidateTag: () => {},
}))

vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => unknown) => void afterQueue.push(Promise.resolve().then(task)),
}))
