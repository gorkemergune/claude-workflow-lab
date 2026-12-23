const ZONE = 'Europe/Berlin'
const DAY = 24 * 60 * 60 * 1000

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

export function endOfMonth(month) {
  const [year, number] = month.split('-').map(Number)
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return startOfMonth(month) + days * DAY
}
