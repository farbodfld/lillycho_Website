import type { Instrumentation } from 'next'

/** Errors nothing caught: while a page, a route or an action ran. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  // The visitor closed the page while an answer was still being made: nobody is waiting for it.
  if (error instanceof Error && error.message.includes('inside `after()` while rendering')) return
  const { logError } = await import('@/lib/log')
  // The pattern of the route, not its address: an order's address is a secret.
  await logError(`${context.routeType} ${context.routePath}`, error)
}
