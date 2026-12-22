import { checkSignature, isUsed, parseEvent, readPayment, record } from './webhook.mjs'

// `request` is { method, path, headers, body }. Header names are in lower case, and the
// body is the text that was sent. `now` returns the time in milliseconds.
export function createApp({ store, secrets, now = Date.now }) {
  async function handle(request) {
    const { method, path } = request
    if (method === 'GET' && path === '/health') return answer(200, { status: 'ok' })
    if (method === 'GET' && path.startsWith('/payments/')) {
      const payment = await readPayment(store, path.slice('/payments/'.length))
      return payment ? answer(200, payment) : answer(404, { error: 'not found' })
    }
    if (method === 'POST' && path === '/webhooks/payments') return receive(request)
    return answer(404, { error: 'not found' })
  }

  async function receive({ headers, body }) {
    const problem = checkSignature(headers['x-signature'], body, { secrets, now: now() })
    if (problem) return answer(problem === 'signature' ? 401 : 400, { error: problem })
    const event = parseEvent(body)
    if (!event) return answer(400, { error: 'body' })
    if (!isUsed(event)) return answer(200, { status: 'ignored' })
    try {
      return answer(200, { status: (await record(store, event)) ? 'ok' : 'duplicate' })
    } catch {
      return answer(500, { error: 'internal' })
    }
  }
  return { handle }
}

const answer = (status, body) => ({ status, body })
