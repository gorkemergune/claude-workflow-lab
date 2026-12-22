import { readFile } from 'node:fs/promises'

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

  async function handle({ method, path }) {
    const url = new URL(path, 'http://local')
    if (method === 'GET' && url.pathname === '/api/rooms') return answer(200, ROOMS)
    if (method === 'GET' && url.pathname === '/api/bookings') {
      const date = url.searchParams.get('date') ?? now().slice(0, 10)
      const bookings = (await readBookings()).filter((booking) => booking.date === date)
      return answer(200, bookings.sort((a, b) => a.start.localeCompare(b.start)).map(({ id, room, date, start, end, name }) => ({ id, room, date, start, end, name })))
    }
    return answer(404, { error: 'not found' })
  }
  return { handle }
}

const answer = (status, body) => ({ status, body })
