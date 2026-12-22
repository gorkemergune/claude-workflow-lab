import { book, cancel, getBookings, getRooms } from './api.js'

const form = document.querySelector('.book')
const message = document.querySelector('.message')
const own = { // the codes of bookings that were made on this device
  all: () => JSON.parse(localStorage.getItem('codes') ?? '{}'),
  save: (codes) => localStorage.setItem('codes', JSON.stringify(codes)),
}
const times = Array.from({ length: 49 }, (_, i) => `${String(8 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString()

function element(tag, text = '', test) {
  const result = document.createElement(tag)
  result.textContent = text
  if (test) result.dataset.test = test
  return result
}

function row(booking) {
  const item = element('li', '', 'booking')
  const time = element('b', `${booking.start}–${booking.end}`)
  item.append(time, element('span', booking.name))
  const code = own.all()[booking.id]
  if (code) {
    const button = element('button', 'Cancel', 'cancel')
    button.setAttribute('aria-label', `Cancel ${booking.start} to ${booking.end}`)
    button.addEventListener('click', async () => {
      const status = await cancel(booking.id, code)
      say([204, 404].includes(status) ? '' : "The booking couldn't be cancelled. Try again.")
      await show()
    })
    item.append(button)
  }
  return item
}

async function show() {
  const date = form.elements.date.value
  const bookings = await getBookings(date)
  document.querySelector('#shown').textContent = date ? new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : 'this day'
  document.querySelector('#rooms').replaceChildren(
    ...rooms.map((room) => {
      const section = element('section')
      const title = element('h3', room.name)
      title.append(element('small', `${room.seats} seats`))
      const list = element('ul')
      list.append(...bookings.filter((one) => one.room === room.id).map(row))
      section.append(title, list.children.length ? list : element('p', 'Free all day'))
      return section
    }),
  )
}

function say(text, fields = {}) {
  message.textContent = text
  message.hidden = !text
  form.querySelectorAll('[data-test="field-error"]').forEach((one) => one.remove())
  for (const field of ['room', 'date', 'start', 'end', 'name']) {
    const input = form.elements[field]
    input.toggleAttribute('aria-invalid', field in fields)
    if (field in fields) input.after(element('span', fields[field], 'field-error'))
  }
  form.querySelector('[aria-invalid]')?.focus()
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  try {
    const { status, body } = await book(Object.fromEntries(new FormData(form)))
    if (status === 201) {
      own.save({ ...own.all(), [body.id]: body.code })
      form.elements.name.value = ''
      say('')
    } else if (status === 409) say(`${body.by.name} has this room from ${body.by.start} until ${body.by.end}. Choose another time or room.`)
    else say('', body.fields)
    await show()
  } catch {
    say("The booking couldn't be sent. Check your connection and try again.")
  }
})
form.elements.date.addEventListener('change', show)

const rooms = await getRooms()
form.elements.room.append(...rooms.map(({ id, name, seats }) => new Option(`${name}, ${seats} seats`, id)))
form.elements.start.append(...times.slice(0, -1).map((time) => new Option(time)))
form.elements.end.append(...times.slice(1).map((time) => new Option(time)))
form.elements.date.value = local.slice(0, 10)
form.elements.start.value = times.find((time) => time > local.slice(11, 16)) ?? times[0]
form.elements.end.value = times[Math.min(times.indexOf(form.elements.start.value) + 4, 48)]
await show()
