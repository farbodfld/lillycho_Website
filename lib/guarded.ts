import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { logError } from '@/lib/log'
import { fail, GENERIC_ERROR, type Failure } from '@/lib/result'

/** Runs an action body; anything it throws is logged and becomes a message. */
export async function guarded<T>(label: string, task: () => Promise<T>): Promise<T | Failure> {
  try {
    return await task()
  } catch (cause) {
    // redirect() and notFound() work by throwing. Those must get through.
    unstable_rethrow(cause)
    await logError(`action ${label}`, cause)
    return fail(GENERIC_ERROR)
  }
}
