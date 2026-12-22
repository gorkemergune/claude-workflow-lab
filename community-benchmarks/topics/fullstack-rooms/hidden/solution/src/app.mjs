import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { checkBooking } from './rules.mjs'

export const ROOMS = [
  { id: 'oak', name: 'Oak', seats: 4 },
  { id: 'birch', name: 'Birch', seats: 8 },
  { id: 'willow', name: 'Willow', seats: 14 },
]

// `file` holds the bookings as a JSON list. `now` returns the local time, such as
// 2027-02-03T09:20. A request is { method, path, headers, body }, with the path as it was
// sent, header names in lower case, and the body as text.
export function createApp({ file, now }) {
  async function readBookings() {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }

  // Changes run one after the other, so two requests can't both find a room free.
  let last = Promise.resolve()
  function change(work) {
    const result = last.then(async () => work(await readBookings()))
    last = result.catch(() => {})
    return result
  }
  async function writeBookings(bookings) {
    await writeFile(`${file}.new`, JSON.stringify(bookings, null, 2))
    await rename(`${file}.new`, file) // never leaves half a file behind
  }

  async function book(body) {
    let wish
    try {
      wish = JSON.parse(body)
    } catch {}
    if (typeof wish !== 'object' || wish === null || Array.isArray(wish)) return answer(400, { error: 'body' })
    const fields = checkBooking(wish, { rooms: ROOMS, now: now() })
    if (Object.keys(fields).length) return answer(422, { error: 'invalid', fields })
    return change(async (bookings) => {
      const { room, date, start, end } = wish
      const [taken] = bookings.filter((one) => one.room === room && one.date === date && one.start < end && start < one.end).sort((a, b) => a.start.localeCompare(b.start))
      if (taken) return answer(409, { error: 'taken', by: { name: taken.name, start: taken.start, end: taken.end } })
      const booking = { id: randomUUID(), code: randomBytes(16).toString('hex'), room, date, start, end, name: wish.name.trim() }
      await writeBookings([...bookings, booking])
      return answer(201, booking)
    })
  }

  const cancel = (id, code) =>
    change(async (bookings) => {
      const booking = bookings.find((one) => one.id === id)
      if (!booking) return answer(404, { error: 'not found' })
      const [given, expected] = [code, booking.code].map((text) => Buffer.from(String(text ?? '')))
      if (!booking.code || given.length !== expected.length || !timingSafeEqual(given, expected)) return answer(403, { error: 'code' })
      await writeBookings(bookings.filter((one) => one !== booking))
      return answer(204)
    })

  async function handle({ method, path, headers, body }) {
    const url = new URL(path, 'http://local')
    if (method === 'GET' && url.pathname === '/api/rooms') return answer(200, ROOMS)
    if (method === 'GET' && url.pathname === '/api/bookings') {
      const date = url.searchParams.get('date') ?? now().slice(0, 10)
      const bookings = (await readBookings()).filter((booking) => booking.date === date)
      return answer(200, bookings.sort((a, b) => a.start.localeCompare(b.start)).map(({ id, room, date, start, end, name }) => ({ id, room, date, start, end, name })))
    }
    if (method === 'POST' && url.pathname === '/api/bookings') return book(body)
    const id = /^\/api\/bookings\/([\w-]+)$/.exec(url.pathname)?.[1]
    if (method === 'DELETE' && id) return cancel(id, headers['x-code'])
    return answer(404, { error: 'not found' })
  }
  return { handle }
}

const answer = (status, body) => ({ status, body })
