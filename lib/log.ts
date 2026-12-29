import 'server-only'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'

/**
 * Errors: one line of JSON for the host's log, and one row in the panel.
 *
 * Neither may hold anything about a customer. Messages from libraries can quote
 * what was sent to them, so everything that could be a detail is taken out.
 */

const DIGIT = '[0-9۰-۹٠-٩]'

export function withoutDetails(text: string): string {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  // Prisma puts the whole query, values included, between its first and last line.
  const short = lines.length > 2 ? `${lines[0]} … ${lines[lines.length - 1]}` : lines.join(' ')
  return short
    .replace(/https?:\/\/[^\s"')]+/g, (url) => (URL.canParse(url) ? new URL(url).host : '[url]'))
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/=\s*\([^)]*\)/g, '=([value])')
    .replace(/"[^"]*"|'[^']*'|«[^»]*»/g, '[text]')
    .replace(/(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{20,}/g, '[key]')
    .replace(new RegExp(`\\+?${DIGIT}(?:[\\s-]?${DIGIT}){6,}`, 'g'), '[number]')
    .slice(0, 400)
}

function describe(cause: unknown) {
  if (!(cause instanceof Error)) return { name: 'Error', message: withoutDetails(typeof cause === 'string' ? cause : 'not an error object'), at: [] }
  const code = 'code' in cause && typeof cause.code === 'string' ? ` ${cause.code}` : ''
  return {
    name: `${cause.name}${code}`,
    message: withoutDetails(cause.message),
    // Where in the code, never the message again.
    at: (cause.stack ?? '').split('\n').filter((line) => /^\s*at /.test(line)).slice(0, 4).map((line) => line.trim()),
  }
}

/** `place` names the part of the shop, never an order, a person or an address. */
export async function logError(place: string, cause: unknown): Promise<void> {
  const { name, message, at } = describe(cause)
  console.error(JSON.stringify({ level: 'error', time: new Date().toISOString(), place, name, message, at }))

  const text = `${name}: ${message}`
  const fingerprint = createHash('sha256').update(`${place}\n${text}`).digest('hex').slice(0, 32)
  try {
    await db.errorLog.upsert({
      where: { fingerprint },
      update: { count: { increment: 1 }, lastAt: new Date() },
      create: { fingerprint, place, message: text },
    })
  } catch {
    // The database may be what is broken. The line above has been written.
  }
}

/** Something worth a line in the host's log that is not an error. */
export const logInfo = (event: string, detail: Record<string, string | number | boolean> = {}) =>
  console.info(JSON.stringify({ level: 'info', time: new Date().toISOString(), event, ...detail }))
