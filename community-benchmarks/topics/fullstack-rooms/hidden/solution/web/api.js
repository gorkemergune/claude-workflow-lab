// With ?fixtures in the address, the page reads files instead of asking the server.
const isFixture = new URLSearchParams(location.search).has('fixtures')

async function get(address, fixture) {
  const response = await fetch(isFixture ? `fixtures/${fixture}.json` : address)
  if (!response.ok) throw new Error(`Loading failed: ${response.status}`)
  return response.json()
}

export const getRooms = () => get('api/rooms', 'rooms')
export const getBookings = (date) => get(`api/bookings?date=${date}`, 'bookings')

export async function book(wish) {
  const response = await fetch('api/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(wish) })
  return { status: response.status, body: await response.json() }
}

export const cancel = async (id, code) => (await fetch(`api/bookings/${id}`, { method: 'DELETE', headers: { 'x-code': code } })).status
