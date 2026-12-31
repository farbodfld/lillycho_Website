import 'server-only'

/** What a change made by staff answers with: one of the two, in Persian. */
export interface AdminActionState {
  error?: string
  ok?: string
}

/** Who is making the change, for the audit log. */
export interface Staff {
  id: string
  name: string
}

/** Thrown inside a transaction to undo it and say why. */
export class Refused extends Error {}

export const TX = { timeout: 20_000, maxWait: 10_000 }

/** Runs a transaction; a `Refused` becomes the message staff see. */
export async function attempt(task: () => Promise<unknown>): Promise<{ error: string } | null> {
  try {
    await task()
    return null
  } catch (cause) {
    if (cause instanceof Refused) return { error: cause.message }
    throw cause
  }
}
