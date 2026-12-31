import 'server-only'
import { toLatinDigits } from '@/lib/format'

/**
 * Short codes for what the model was shown, such as `m4` for one variant.
 *
 * The model passes a code back and the server turns it into the real thing. A
 * code that was not handed out in the same conversation stands for nothing.
 */
export interface Target {
  productId: string
  /** One variant. */
  variantId?: string
  /** Every variant with this value, e.g. {"سایز":"بزرگ"}. Neither: all of them. */
  option?: Record<string, string>
}

export class Codes {
  private readonly known: Map<string, Target>

  constructor(saved: unknown = {}) {
    this.known = new Map(Object.entries((saved ?? {}) as Record<string, Target>))
  }

  /** The same thing keeps its code for the whole conversation. */
  give(target: Target): string {
    const wanted = JSON.stringify(target)
    for (const [code, known] of this.known) if (JSON.stringify(known) === wanted) return code
    const code = `m${this.known.size + 1}`
    this.known.set(code, target)
    return code
  }

  read(code: string): Target | null {
    return this.known.get(toLatinDigits(code).trim().toLowerCase()) ?? null
  }

  toJSON() {
    return Object.fromEntries(this.known)
  }
}
