import { ApiError, readObject } from './errors.mjs'
import { createPeople } from './people.mjs'
import { weeklyReport } from './reports.mjs'
import { createStore } from './store.mjs'
import { createTicket, findTicket, listTickets } from './tickets.mjs'

// `folder` holds the data. `now` returns the time, such as 2027-02-03T10:00:00.000Z.
// A request is { method, path, headers, body }, with header names in lower case and the
// body as text.
export function createApp({ folder, now }) {
  const store = createStore(folder)
  const people = createPeople(folder)

  const routes = [
    ['GET', /^\/api\/tickets$/, async ({ query }) => [200, await listTickets(store, { status: query.get('status'), page: Number(query.get('page') ?? 1) })]],
    ['POST', /^\/api\/tickets$/, async ({ user, body }) => [201, await createTicket(store, readObject(body), { user, now: now() })]],
    ['GET', /^\/api\/tickets\/(\d+)$/, async ({ match }) => [200, await findTicket(store, Number(match[1]))]],
    ['GET', /^\/api\/reports\/weekly$/, async ({ user, query }) => [200, await weeklyReport(store, query.get('week'), user)]],
  ]

  async function handle({ method, path, headers, body }) {
    try {
      const url = new URL(path, 'http://local')
      const user = await people.find(headers['x-user'])
      for (const [wanted, pattern, run] of routes) {
        const match = pattern.exec(url.pathname)
        if (match && method === wanted) {
          const [status, answer] = await run({ user, body, match, query: url.searchParams })
          return { status, body: answer }
        }
      }
      throw new ApiError(404, 'not_found', 'There is nothing here.')
    } catch (error) {
      if (error instanceof ApiError) return { status: error.status, body: error.body }
      console.error(error)
      return { status: 500, body: { error: { code: 'internal', message: 'Something went wrong.' } } }
    }
  }
  return { handle }
}
