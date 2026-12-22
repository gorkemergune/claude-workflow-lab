const [OPENS, CLOSES, LONGEST, STEP] = [8 * 60, 20 * 60, 4 * 60, 15]

function minutes(text) {
  const [, hours, rest] = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text) ?? []
  return hours === undefined ? null : Number(hours) * 60 + Number(rest)
}

const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text)

// Returns a text for each field that is wrong.
export function checkBooking({ room, date, start, end, name }, { rooms, now }) {
  const fields = {}
  const [today, time] = now.split('T')
  if (!rooms.some(({ id }) => id === room)) fields.room = 'Choose a room.'
  if (!isDate(date)) fields.date = 'Choose a date.'
  else if (date < today) fields.date = 'This day is over.'

  const [from, to] = [minutes(start), minutes(end)]
  const isStep = (value) => value !== null && value % STEP === 0 && value >= OPENS && value <= CLOSES
  if (!isStep(from) || from === CLOSES) fields.start = 'Choose a quarter hour from 08:00 to 19:45.'
  else if (date === today && start <= time) fields.start = 'This time has already begun.'
  if (!isStep(to)) fields.end = 'Choose a quarter hour up to 20:00.'
  else if (from !== null && to <= from) fields.end = 'The end has to be after the start.'
  else if (from !== null && to - from > LONGEST) fields.end = 'A booking can last up to 4 hours.'

  const length = typeof name === 'string' ? name.trim().length : 0
  if (length < 1 || length > 60) fields.name = 'Enter a name with up to 60 characters.'
  return fields
}
