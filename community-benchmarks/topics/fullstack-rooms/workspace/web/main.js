import { getBookings, getRooms } from './api.js'

const day = document.querySelector('#day')
const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
day.value = local.toISOString().slice(0, 10)
const rooms = await getRooms()

async function show() {
  const bookings = await getBookings(day.value)
  document.querySelector('#rooms').replaceChildren(
    ...rooms.map((room) => {
      const section = document.createElement('section')
      const title = document.createElement('h2')
      title.textContent = `${room.name} (${room.seats} seats)`
      const list = document.createElement('ul')
      for (const booking of bookings.filter((one) => one.room === room.id)) {
        const item = document.createElement('li')
        item.dataset.test = 'booking'
        item.textContent = `${booking.start}–${booking.end} ${booking.name}`
        list.append(item)
      }
      section.append(title, list)
      return section
    }),
  )
}

day.addEventListener('change', show)
await show()
