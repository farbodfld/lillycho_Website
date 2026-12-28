import { AsyncLocalStorage } from 'node:async_hooks'

/** One visitor: their cookies, their IP, and which pages their actions refreshed. */
export interface Visitor {
  cookies: Map<string, string>
  ip: string
  revalidated: string[]
}

let nextIp = 0
export const visitor = (cookies: Record<string, string> = {}): Visitor => ({
  cookies: new Map(Object.entries(cookies)),
  ip: `10.${process.pid % 250}.${(nextIp >> 8) % 250}.${nextIp++ % 250}`,
  revalidated: [],
})

const storage = new AsyncLocalStorage<Visitor>()
const nobody = visitor()
export const current = () => storage.getStore() ?? nobody

/** Work handed to `after()`. */
export const afterQueue: Promise<unknown>[] = []

/** What happened when a visitor ran something: a value, a redirect, or a throw. */
export interface Outcome<T> {
  value?: T
  redirect?: string
  threw?: unknown
}

export async function as<T>(who: Visitor, task: () => Promise<T>): Promise<Outcome<T>> {
  return storage.run(who, async () => {
    try {
      return { value: await task() }
    } catch (cause) {
      const digest = (cause as { digest?: unknown })?.digest
      if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT')) {
        return { redirect: digest.split(';').slice(2, -2).join(';') }
      }
      return { threw: cause }
    } finally {
      await Promise.all(afterQueue.splice(0))
    }
  })
}
