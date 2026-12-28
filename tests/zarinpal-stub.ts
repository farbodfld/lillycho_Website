import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { vi } from 'vitest'

/**
 * A stand-in for ZarinPal: a real HTTP server that answers in the shapes its
 * documentation gives. The driver's requests to *.zarinpal.com are sent here,
 * so everything from `fetch` to reading the reply is the real thing.
 */
export type VerifyAnswer = 'paid' | 'verified-before' | 'unpaid' | 'silent' | 'down' | 'html' | number

interface Session {
  amount: number
  answer: VerifyAnswer
}

const body = async (request: IncomingMessage) => {
  let text = ''
  for await (const chunk of request) text += chunk
  return JSON.parse(text) as Record<string, unknown>
}

export async function startZarinpalStub() {
  const sessions = new Map<string, Session>()
  const requests: { path: string; body: Record<string, unknown> }[] = []

  const server = createServer(async (request, response) => {
    const path = request.url ?? ''
    const input = await body(request)
    requests.push({ path, body: input })
    const reply = (value: object) => {
      response.setHeader('content-type', 'application/json')
      response.end(JSON.stringify(value))
    }
    const refuse = (code: number, message: string) =>
      reply({ data: [], errors: { code, message, validations: [] } })

    if (path === '/pg/v4/payment/request.json') {
      const authority = `A${randomUUID().replaceAll('-', '').padStart(35, '0')}`
      sessions.set(authority, { amount: Number(input.amount), answer: 'unpaid' })
      return reply({
        data: { code: 100, message: 'Success', authority, fee_type: 'Merchant', fee: 100 },
        errors: [],
      })
    }

    const session = sessions.get(String(input.authority))
    if (path !== '/pg/v4/payment/verify.json' || !session) return refuse(-54, 'Invalid authority.')
    const { answer } = session
    if (answer === 'silent') return void request.socket.destroy()
    if (answer === 'down') {
      response.statusCode = 503
      return void response.end('Service Unavailable')
    }
    if (answer === 'html') return void response.end('<html>maintenance</html>')
    if (typeof answer === 'number') return refuse(answer, `error ${answer}`)
    if (session.amount !== input.amount) return refuse(-50, 'Session is not valid, amounts values is not the same.')
    if (answer === 'unpaid') return refuse(-51, 'Session is not valid, session is not active paid try.')
    session.answer = 'verified-before'
    reply({
      data: {
        code: answer === 'paid' ? 100 : 101,
        message: 'Verified',
        card_hash: '1EBE3EBE',
        card_pan: '502229******5995',
        ref_id: 201,
        fee_type: 'Merchant',
        fee: 0,
      },
      errors: [],
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const realFetch = globalThis.fetch

  return {
    requests,
    /** Turns the driver on and points its requests here. Undone by vi.unstubAll…. */
    use() {
      vi.stubEnv('PAYMENT_DRIVER', 'zarinpal')
      vi.stubEnv('ZARINPAL_MERCHANT_ID', '11111111-2222-3333-4444-555555555555')
      vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) => {
        const url = new URL(String(input))
        if (!url.hostname.endsWith('.zarinpal.com')) return realFetch(input, init)
        return realFetch(`http://127.0.0.1:${port}${url.pathname}`, init)
      })
    },
    answer(authority: string, answer: VerifyAnswer) {
      const session = sessions.get(authority)
      if (!session) throw new Error('no such session')
      session.answer = answer
    },
    asked: (authority: string) =>
      requests.filter((r) => r.path.endsWith('verify.json') && r.body.authority === authority).length,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}
