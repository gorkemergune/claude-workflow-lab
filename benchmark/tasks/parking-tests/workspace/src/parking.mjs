const MINUTE = 60_000
const DAY_MINUTES = 24 * 60

export const PRICES = {
  freeMinutes: 30,
  hour: 300,
  dayMaximum: 2000,
  lostTicket: 4000,
  chargingDiscount: 20,
}

/**
 * Returns the fee in cents.
 *
 * @param {{ entry: string, exit: string, isCharging?: boolean, isMember?: boolean, hasLostTicket?: boolean }} stay
 */
export function parkingFee({ entry, exit, isCharging = false, isMember = false, hasLostTicket = false }) {
  const start = parseDate(entry)
  const end = parseDate(exit)
  if (end < start) throw new RangeError('The stay ends before it starts')

  if (hasLostTicket) return PRICES.lostTicket
  if (isMember && isWeekend(start)) return 0

  const minutes = Math.ceil((end - start) / MINUTE)
  if (minutes <= PRICES.freeMinutes) return 0

  const days = Math.floor(minutes / DAY_MINUTES)
  const hours = Math.ceil((minutes % DAY_MINUTES) / 60)
  const fee = days * PRICES.dayMaximum + Math.min(hours * PRICES.hour, PRICES.dayMaximum)
  return isCharging ? Math.floor((fee * (100 - PRICES.chargingDiscount)) / 100) : fee
}

function parseDate(text) {
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) throw new TypeError(`Can't read the date "${text}"`)
  return date
}

function isWeekend(date) {
  const day = date.getUTCDay()
  return day === 0 || day === 6
}
