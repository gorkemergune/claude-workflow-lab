const ZONE = 'Europe/Berlin'

const names = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, timeZoneName: 'longOffset' })

// How far the clocks in our time zone are ahead of UTC, in milliseconds.
function offsetAt(time) {
  const name = names.formatToParts(time).find(({ type }) => type === 'timeZoneName').value
  const [, hours, minutes] = /GMT\+(\d+):(\d+)/.exec(name)
  return (Number(hours) * 60 + Number(minutes)) * 60_000
}

// Midnight at the start of the month, in our time zone.
export function startOfMonth(month) {
  const midnight = Date.parse(`${month}-01T00:00:00Z`)
  return midnight - offsetAt(midnight)
}

// Midnight at the start of the next month. Months in which the clocks change are an hour
// longer or shorter than their days.
export function endOfMonth(month) {
  const [year, number] = month.split('-').map(Number)
  return startOfMonth(new Date(Date.UTC(year, number)).toISOString().slice(0, 7))
}
