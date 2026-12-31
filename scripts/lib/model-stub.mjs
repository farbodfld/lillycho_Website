/**
 * A stand-in for the language model: a real HTTP server that answers in the
 * OpenAI chat format, with whatever a test tells it to say next.
 *
 *   say('سلام')                               words
 *   say(call('find_products', { text }))      one or more tool calls
 *   say({ status: 429, code: 'busy' })        a refusal
 *   say({ after: 2000, text: 'دیر' })         a slow answer
 *   say((request) => …)                       decided from what was sent
 *
 * With nothing left to say it answers «سلام».
 */
import { createServer } from 'node:http'

export const call = (name, args) => ({ calls: [{ name, args }] })
export const calls = (...list) => ({ calls: list.flatMap((one) => one.calls) })

export async function startModelStub(port = 0) {
  const queue = []
  const requests = []
  const server = createServer(async (request, response) => {
    let raw = ''
    for await (const chunk of request) raw += chunk
    const body = JSON.parse(raw)
    requests.push({ path: request.url, key: request.headers.authorization, body })
    let next = queue.shift() ?? 'سلام'
    if (typeof next === 'function') next = next(body)
    if (typeof next === 'string') next = { text: next }
    if (next.after) await new Promise((resolve) => setTimeout(resolve, next.after))
    response.setHeader('content-type', 'application/json')
    if (next.status) {
      response.statusCode = next.status
      if (next.retryAfter !== undefined) response.setHeader('retry-after', String(next.retryAfter))
      if (next.to) response.setHeader('location', next.to)
      return response.end(JSON.stringify({ error: { code: next.code ?? null, message: 'refused' } }))
    }
    if (next.raw !== undefined) return response.end(next.raw)
    const tool_calls = next.calls?.map(({ name, args }, index) => ({
      id: `c${requests.length}_${index}`,
      type: 'function',
      function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
    }))
    response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: next.text ?? null, ...(tool_calls ? { tool_calls } : {}) } }] }))
  })
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const { port: at } = server.address()
  return {
    env: { AI_BASE_URL: `http://127.0.0.1:${at}/v1`, AI_API_KEY: 'test-key', AI_MODEL: 'test-model' },
    requests,
    say: (...answers) => void queue.push(...answers),
    reset: () => {
      queue.length = 0
      requests.length = 0
    },
    stop: () => {
      server.closeAllConnections()
      return new Promise((resolve) => server.close(resolve))
    },
  }
}
