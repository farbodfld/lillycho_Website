import 'server-only'
import { timingSafeEqual } from 'node:crypto'

const configured = () => process.env.ADMIN_SETUP_CODE ?? ''

function matches(given: string, expected: string): boolean {
  const a = Buffer.from(given.trim())
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** For making the first owner. A developer's machine may do without a code. */
export const setupCodeMatches = (given: string) =>
  configured() ? matches(given, configured()) : process.env.NODE_ENV !== 'production'

/**
 * Whether this code lets the owner called `username` choose a new password.
 *
 * Nothing can reach the owner's phone or email yet, so it is the setup code from
 * the server's environment. Once something can, a one-time code sent to that
 * owner is checked here instead, and nothing else about recovery changes.
 * Without a code on the server there is no recovery, on any machine.
 */
export async function recoveryCodeMatches(_username: string, given: string): Promise<boolean> {
  return configured() !== '' && matches(given, configured())
}
