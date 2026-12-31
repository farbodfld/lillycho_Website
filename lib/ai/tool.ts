import 'server-only'
import { z } from 'zod'
import type { Codes } from '@/lib/ai/codes'
import type { ToolDefinition } from '@/lib/ai/model'
import { toLatinDigits } from '@/lib/format'
import { logError } from '@/lib/log'

/**
 * What the model can ask the server to do: a name, a description, a flat list
 * of fields and a function. Nested fields do not survive the host, so a tool
 * that has one is refused when the code is loaded.
 */

/** What one message has led to so far. */
export interface Turn {
  conversationId: string
  codes: Codes
  /** Changes waiting for staff. */
  proposals: string[]
  draft: Record<string, unknown> | null
  cartChanged: boolean
  /** The most the customer wants to pay, and whether anything costs that little. */
  budget: { max: number; fits: boolean } | null
  /** A report was read, so «ثبت شد» may be about an order and not about a change. */
  reported: boolean
  /** Addresses of the products the answer names, checked against the shop. */
  products: string[]
}

export interface Tool extends ToolDefinition {
  run(raw: string, turn: Turn): Promise<{ result: object; empty?: true }>
}

const FLAT = ['string', 'integer', 'number', 'boolean']
interface Field {
  type?: string
  enum?: unknown[]
  items?: { type?: string }
  description?: string
}

function flatParameters(name: string, input: z.ZodObject) {
  const schema = z.toJSONSchema(input, { io: 'input' }) as { properties?: Record<string, Field>; required?: string[] }
  const properties = Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([field, { type, enum: values, items, description }]) => {
      const list = type === 'array' && items?.type === 'string'
      if (!list && !FLAT.includes(type ?? '')) throw new Error(`Tool ${name}: "${field}" is not flat.`)
      return [field, { type, ...(values ? { enum: values } : {}), ...(list ? { items: { type: 'string' } } : {}), description }]
    }),
  )
  return { type: 'object', properties, required: schema.required ?? [] }
}

/** Numbers arrive as text now and then, and unknown fields as null or nothing. */
function tidy(value: unknown, fields: Record<string, Field>): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const kept = Object.entries(value).filter(([, entry]) => entry !== null && entry !== '')
  return Object.fromEntries(
    kept.map(([name, entry]) => {
      const number = ['integer', 'number'].includes(fields[name]?.type ?? '') && typeof entry === 'string'
      return [name, number ? Number(toLatinDigits(entry).replace(/[,٬\s]/g, '')) : entry]
    }),
  )
}

export function defineTool<S extends z.ZodObject>(spec: {
  name: string
  description: string
  input: S
  run(input: z.output<S>, turn: Turn): Promise<object>
}): Tool {
  const { name, description, input } = spec
  const parameters = flatParameters(name, input)
  return {
    name,
    description,
    parameters,
    async run(raw, turn) {
      let given: unknown = null
      try {
        given = JSON.parse(raw)
      } catch {}
      const tidied = tidy(given, parameters.properties)
      if (parameters.required.length && !Object.keys(tidied).length) {
        return { empty: true, result: { error: 'The arguments did not arrive. Nothing happened. Call the tool once more with all of them.' } }
      }
      const parsed = input.safeParse(tidied)
      if (!parsed.success) {
        const [issue] = parsed.error.issues
        return { result: { error: `Nothing happened. ${issue.path.join('.')}: ${issue.message}` } }
      }
      try {
        return { result: await spec.run(parsed.data, turn) }
      } catch (cause) {
        await logError(`ai tool ${name}`, cause)
        return { result: { error: 'This did not work. Nothing happened.' } }
      }
    },
  }
}
