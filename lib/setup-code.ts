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
