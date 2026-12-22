// `request` is { method, path, headers, body }. Header names are in lower case, and the
// body is the text that was sent. `now` returns the time in milliseconds.
export function createApp({ store, secrets, now = Date.now }) {
  async function handle(request) {
    const { method, path } = request
    if (method === 'GET' && path === '/health') return answer(200, { status: 'ok' })
    if (method === 'GET' && path.startsWith('/payments/')) {
      const payment = await store.get(path.slice(1))
      return payment ? answer(200, payment) : answer(404, { error: 'not found' })
    }
    return answer(404, { error: 'not found' })
  }
  return { handle }
}

const answer = (status, body) => ({ status, body })
