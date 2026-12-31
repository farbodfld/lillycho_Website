import 'server-only'
import { AI } from '@/lib/ai/limits'
import { closedUntil, closeFor, reopen, takeOne, usedOf } from '@/lib/rate-limit'

/**
 * The free requests of the whole shop, shared by everybody who writes to it.
 * The last part of the day is kept for staff.
 */
export type Side = 'window' | 'owner'

const SHOP = 'ai.shop'
const PAUSED = 'ai.paused'
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Takes one request, waiting a little when the minute is full. Null: go ahead. */
export async function takeRequest(side: Side): Promise<'busy' | 'quota' | null> {
  if (await closedUntil(PAUSED)) return 'quota'
  const giveUp = Date.now() + AI.minuteWaitMs
  while (!(await takeOne(SHOP, 'minute', AI.shopPerMinute))) {
    if (Date.now() + 1000 > giveUp) return 'busy'
    await pause(1000)
  }
  const day = side === 'owner' ? AI.shopPerDay : AI.shopPerDay - AI.keptForOwner
  return (await takeOne(SHOP, 'day', day)) ? null : 'quota'
}

/** The host says the day is used up. Asking it again at once would only be refused. */
export const pauseQuota = () => closeFor(PAUSED, AI.pauseMs)
export const endPause = () => reopen(PAUSED)

export async function readUse() {
  const [used, pausedUntil] = await Promise.all([usedOf(SHOP, 'day'), closedUntil(PAUSED)])
  return { used, limit: AI.shopPerDay, forCustomers: AI.shopPerDay - AI.keptForOwner, pausedUntil }
}
