export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

const addDays = (date, days) => new Date(date.getTime() + days * 86_400_000)
const position = (date) => (date.getUTCDay() + 6) % 7 // 0 is Monday
const text = (date) => date.toISOString().slice(0, 10)

export const dayOf = (time) => DAYS[position(new Date(time))]

// The first and the last day of a week. Week 1 is the week with 4 January.
export function weekRange(week) {
  const [, year, number] = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/.exec(week ?? '') ?? []
  if (!year) return null
  const fourth = new Date(Date.UTC(Number(year), 0, 4))
  const monday = addDays(fourth, (Number(number) - 1) * 7 - position(fourth))
  return { from: text(monday), to: text(addDays(monday, 6)) }
}
