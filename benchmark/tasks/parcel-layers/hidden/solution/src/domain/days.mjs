// Times are texts or Dates, and days are texts such as 2027-02-05.

export const day = (time) => new Date(time).toISOString().slice(0, 10)
export const clockTime = (time) => new Date(time).toISOString().slice(11, 16)
export const daysBetween = (from, to) => Math.floor((new Date(day(to)) - new Date(day(from))) / (24 * 60 * 60 * 1000))

// Sundays don't count.
export function addWorkingDays(time, count) {
  const date = new Date(time)
  while (count > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    if (date.getUTCDay() !== 0) count--
  }
  return date
}

export function promisedDay({ scans, registeredAt }) {
  const hub = scans.findLast(({ place }) => place === 'hub')
  if (!hub) return addWorkingDays(registeredAt, 3)
  // What reaches the hub in the afternoon goes out a day later.
  return addWorkingDays(hub.at, new Date(hub.at).getUTCHours() >= 14 ? 2 : 1)
}
