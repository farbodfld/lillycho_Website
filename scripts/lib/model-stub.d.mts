export type Answer =
  | string
  | { text?: string; after?: number; status?: number; code?: string; retryAfter?: number; to?: string; raw?: string; calls?: { name: string; args: object | string }[] }
type Calls = { calls: { name: string; args: object | string }[] }

export function call(name: string, args: object | string): Calls
export function calls(...list: Calls[]): Calls
export function startModelStub(port?: number): Promise<{
  env: { AI_BASE_URL: string; AI_API_KEY: string; AI_MODEL: string }
  requests: { path: string; key?: string; body: unknown }[]
  // The body is whatever was sent, so a test says what it expects there.
  say(...answers: (Answer | ((body: never) => Answer))[]): void
  reset(): void
  stop(): Promise<void>
}>
