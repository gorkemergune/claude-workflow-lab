import { addDays, daysInMonth, isLeapYear } from './dates.mjs'

const HEAT = [170, 150, 130, 80, 40, 40 / 3, 40 / 3, 40 / 3, 30, 80, 120, 160]

export function createSettlement({ flats, years }, year) {
  const { costs, meters } = years[year]
  const [first, last] = [`${year}-01-01`, `${year}-12-31`]
  const parties = []
  const landlord = { shares: [] }
  const latest = (list, time) => list.filter(({ from }) => from <= time).sort((a, b) => (a.from < b.from ? 1 : -1))[0]
  const calendar = []
  for (const { id, area, tenancies } of flats) {
    const own = [...tenancies].sort((a, b) => (a.from < b.from ? -1 : 1)).map((tenancy) => ({ flat: id, tenancy, days: 0, months: {}, shares: [] }))
    let open = []
    for (let day = first; day <= last; day = addDays(day, 1)) {
      const month = Number(day.slice(5, 7))
      const tenant = own.find(({ tenancy: { from, to } }) => from <= day && (to === null || day <= to))
      const entry = { id, day, party: tenant ?? landlord, flat: 1, area, person: tenant ? latest(tenant.tenancy.persons, day).count : 1, heat: HEAT[month - 1] / daysInMonth(year, month) }
      calendar.push(entry)
      open.push(entry)
      const reading = meters[id].find(({ date }) => date === day)
      if (reading) {
        const all = open.reduce((sum, { heat }) => sum + heat, 0)
        for (const each of open) each.use = (reading.units * each.heat) / all
        open = []
      }
      if (!tenant) continue
      tenant.from ??= day
      tenant.to = day
      tenant.days++
      tenant.months[month] = (tenant.months[month] ?? 0) + 1
    }
    parties.push(...own.filter(({ days }) => days))
  }
  const everyone = [...parties, landlord]
  const divide = (cents, by, entries) => {
    const weights = everyone.map((party) => entries.filter((entry) => entry.party === party).reduce((sum, entry) => sum + entry[by], 0))
    const all = weights.reduce((sum, weight) => sum + weight, 0)
    const exact = weights.map((weight) => (cents * weight) / all)
    const parts = exact.map(Math.floor)
    const order = exact.map((_, index) => index).sort((a, b) => exact[b] - parts[b] - (exact[a] - parts[a]) || a - b)
    for (const index of order.slice(0, cents - parts.reduce((sum, part) => sum + part, 0))) parts[index]++
    return parts
  }
  for (const { name, cents, by, from = first, to = last, flats: only } of costs) {
    const entries = calendar.filter(({ id, day }) => day >= from && day <= to && (!only || only.includes(id)))
    const basic = Math.round(cents * 0.3)
    const [one, two] = by === 'heating' ? [divide(basic, 'area', entries), divide(cents - basic, 'use', entries)] : [divide(cents, by, entries), []]
    everyone.forEach(({ shares }, index) => shares.push({ name, cents: one[index] + (two[index] ?? 0) }))
  }
  const sum = (shares) => shares.reduce((total, { cents }) => total + cents, 0)
  return {
    year,
    parties: parties.map(({ flat, tenancy, from, to, days, months, shares }) => {
      const advance = (month) => latest(tenancy.advances, `${year}-${String(month).padStart(2, '0')}`).cents
      const total = sum(shares)
      const advances = Object.entries(months).reduce((paid, [month, count]) => paid + Math.round((advance(month) * count) / daysInMonth(year, Number(month))), 0)
      const newAdvance = to !== last ? null : days < 90 ? advance(12) : Math.ceil((total * (isLeapYear(year) ? 366 : 365)) / days / 12 / 100) * 100
      return { flat, tenant: tenancy.tenant, from, to, days, shares, total, advances, balance: total - advances, newAdvance }
    }),
    landlord: { shares: landlord.shares, total: sum(landlord.shares) },
  }
}
