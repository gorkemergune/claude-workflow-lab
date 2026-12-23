import { createServer } from 'node:http'
import { HttpError } from './errors.mjs'
import * as lists from './lists.mjs'
import { openStore } from './store.mjs'
import { sync } from './sync.mjs'

const MOST_BYTES = 16_000
// Enough for the most changes with the longest texts, even if every character is escaped.
const MOST_BYTES_OF_SYNC = 2_000_000

// Each handler gets { data, user, body, now } and the parts of the path. What it returns is the
// answer. Without one, the answer is 204.
const routes = [
  ['GET', '/lists', ({ data, user }) => lists.listsOf(data, user)],
  ['POST', '/lists', ({ data, user, body }) => lists.addList(data, user, body)],
  ['DELETE', '/lists/:list', ({ data, user }, list) => lists.removeList(data, user, list)],
  ['POST', '/lists/:list/members', ({ data, user, body }, list) => lists.addMember(data, user, list, body)],
  ['DELETE', '/lists/:list/members/:name', ({ data, user }, list, name) => lists.removeMember(data, user, list, name)],
  ['GET', '/lists/:list/items', ({ data, user }, list) => lists.itemsOf(data, user, list)],
  ['POST', '/lists/:list/items', ({ data, user, body, now }, list) => lists.addItem(data, user, list, body, now)],
  ['PATCH', '/lists/:list/items/:item', ({ data, user, body, now }, list, item) => lists.changeItem(data, user, list, item, body, now)],
  ['DELETE', '/lists/:list/items/:item', ({ data, user }, list, item) => lists.removeItem(data, user, list, item)],
  ['POST', '/sync', ({ data, user, body, now }) => sync(data, user, body, now), MOST_BYTES_OF_SYNC],
].map(([method, path, handle, mostBytes = MOST_BYTES]) => ({ method, pattern: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), handle, mostBytes }))

// "clock" returns the current time in milliseconds.
export function createApp({ file, clock = Date.now }) {
  const store = openStore(file)

  async function answer(request) {
    const { pathname } = new URL(request.url, 'http://localhost')
    const [, token] = /^Bearer (.+)$/.exec(request.headers.authorization ?? '') ?? []
    const user = store.data.users.find((each) => each.token === token)?.name
    if (!user) throw new HttpError(401, 'Please sign in')
    const matching = routes.filter(({ pattern }) => pattern.test(pathname))
    const route = matching.find(({ method }) => method === request.method)
    if (!route) throw matching.length ? new HttpError(405, 'This is not possible here') : new HttpError(404, 'There is nothing here')
    const body = ['POST', 'PATCH'].includes(request.method) ? await readBody(request, route.mostBytes) : undefined
    const result = route.handle({ data: store.data, user, body, now: clock() }, ...route.pattern.exec(pathname).slice(1).map(decodeURIComponent))
    if (request.method !== 'GET') store.save()
    return result
  }

  return createServer(async (request, response) => {
    try {
      const result = await answer(request)
      send(response, result === undefined ? 204 : request.method === 'POST' ? 201 : 200, result)
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error)
      send(response, error.status ?? 500, { error: error instanceof HttpError ? error.message : 'Something went wrong' })
    }
  })
}

async function readBody(request, mostBytes) {
  const parts = []
  let size = 0
  for await (const part of request) {
    size += part.length
    if (size > mostBytes) throw new HttpError(413, 'This is too long')
    parts.push(part)
  }
  try {
    const body = JSON.parse(Buffer.concat(parts).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {}
  throw new HttpError(400, 'The body must be a JSON object')
}

function send(response, status, body) {
  if (body === undefined) return response.writeHead(status).end()
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body))
}
