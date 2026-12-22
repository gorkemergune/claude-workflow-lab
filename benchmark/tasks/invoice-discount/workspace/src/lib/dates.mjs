// The last day of a month such as "2026-11".
export function endOfMonth(month) {
  const [year, number] = month.split('-').map(Number)
  return toText(new Date(Date.UTC(year, number, 0)))
}

export function addDays(date, days) {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return toText(result)
}

const toText = (date) => date.toISOString().slice(0, 10)
