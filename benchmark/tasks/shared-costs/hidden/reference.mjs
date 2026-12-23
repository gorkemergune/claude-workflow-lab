// Calculates a settlement day by day with exact fractions, straight from docs/settlement.md.

const gcd = (a, b) => (b ? gcd(b, a % b) : a < 0n ? -a : a)
const fraction = (n, d = 1n) => {
  const by = gcd(n, d)
  return { n: n / by, d: d / by }
}
const add = (a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d)
const times = (a, b) => fraction(a.n * b.n, a.d * b.d)
const over = (a, b) => fraction(a.n * b.d, a.d * b.n)
const ZERO = fraction(0n)
const whole = (number) => fraction(BigInt(number))
const floor = ({ n, d }) => n / d // never negative here
const HEAT = [170n, 150n, 130n, 80n, 40n, null, null, null, 30n, 80n, 120n, 160n].map((number) => (number === null ? fraction(40n, 3n) : fraction(number)))

const text = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
const lastDay = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()
const at = (list, date) => list.filter(({ from }) => from <= date).sort((a, b) => (a.from < b.from ? 1 : -1))[0]

// What each day of the year counts for in every flat: its party, persons, and consumption.
function daysOf(flat, year, readings) {
  const days = []
  let since = 0
  const list = readings.toSorted((a, b) => (a.date < b.date ? -1 : 1))
  for (let month = 1; month <= 12; month++) {
    for (let day = 1; day <= lastDay(year, month); day++) {
      const date = text(year, month, day)
      const tenancy = flat.tenancies.find(({ from, to }) => from <= date && (to === null || date <= to)) ?? null
      days.push({ date, month, tenancy, persons: tenancy ? at(tenancy.persons, date).count : 1, warmth: over(HEAT[month - 1], whole(lastDay(year, month))) })
      const reading = list.find((each) => each.date === date)
      if (!reading) continue
      const own = days.slice(since)
      const sum = own.reduce((total, { warmth }) => add(total, warmth), ZERO)
      for (const each of own) each.use = times(whole(reading.units), over(each.warmth, sum))
      since = days.length
    }
  }
  return days
}

export function settle({ flats, years }, year) {
  const { costs, meters } = years[year]
  const landlord = {}
  const parties = []
  const calendar = new Map()
  for (const flat of flats) {
    const own = new Map()
    calendar.set(flat, daysOf(flat, year, meters[flat.id]))
    for (const day of calendar.get(flat)) {
      const { tenancy, date, month } = day
      if (tenancy && !own.has(tenancy)) own.set(tenancy, { flat: flat.id, tenancy, from: date, days: 0, months: new Map() })
      day.party = tenancy ? own.get(tenancy) : landlord
      if (!tenancy) continue
      day.party.to = date
      day.party.days++
      day.party.months.set(month, (day.party.months.get(month) ?? 0) + 1)
    }
    parties.push(...own.values())
  }
  const everyone = [...parties, landlord]
  for (const party of everyone) party.shares = []
  for (const { name, cents, by, from = '', to = '9999', flats: only } of costs) {
    const weights = new Map(everyone.map((party) => [party, { flat: ZERO, area: ZERO, person: ZERO, use: ZERO }]))
    for (const flat of flats) {
      if (only && !only.includes(flat.id)) continue
      const area = fraction(BigInt(Math.round(flat.area * 100)), 100n)
      for (const { date, party, persons, use } of calendar.get(flat)) {
        if (date < from || date > to) continue
        const own = weights.get(party)
        weights.set(party, { flat: add(own.flat, whole(1)), area: add(own.area, area), person: add(own.person, whole(persons)), use: add(own.use, use) })
      }
    }
    const sum = (key) => [...weights.values()].reduce((total, own) => add(total, own[key]), ZERO)
    const sums = { flat: sum('flat'), area: sum('area'), person: sum('person'), use: sum('use') }
    const part = (party, key) => over(weights.get(party)[key], sums[key])
    const exact = everyone.map((party) => times(whole(cents), by === 'heating' ? add(times(fraction(3n, 10n), part(party, 'area')), times(fraction(7n, 10n), part(party, 'use'))) : part(party, by)))
    const down = exact.map(floor)
    const rest = exact.map((share, index) => add(share, fraction(-down[index])))
    const missing = Number(BigInt(cents) - down.reduce((total, value) => total + value, 0n))
    const order = everyone.map((_, index) => index).sort((a, b) => {
      const difference = rest[b].n * rest[a].d - rest[a].n * rest[b].d
      return difference > 0n ? 1 : difference < 0n ? -1 : a - b
    })
    for (const index of order.slice(0, missing)) down[index]++
    everyone.forEach((party, index) => party.shares.push({ name, cents: Number(down[index]) }))
  }
  const totalOf = ({ shares }) => shares.reduce((sum, { cents }) => sum + cents, 0)
  const yearDays = lastDay(year, 2) + 337
  return {
    year,
    parties: parties.map((party) => {
      const { flat, tenancy, from, to, days, months, shares } = party
      const advanceIn = (month) => at(tenancy.advances, text(year, month, 1).slice(0, 7)).cents
      let advances = 0
      for (const [month, count] of months) advances += Number((2n * BigInt(advanceIn(month)) * BigInt(count) + BigInt(lastDay(year, month))) / (2n * BigInt(lastDay(year, month))))
      const total = totalOf(party)
      const [top, bottom] = [BigInt(total) * BigInt(yearDays), BigInt(days) * 1200n]
      const isThere = to === text(year, 12, 31)
      return { flat, tenant: tenancy.tenant, from, to, days, shares, total, advances, balance: total - advances, newAdvance: !isThere ? null : days < 90 ? advanceIn(12) : Number((top + bottom - 1n) / bottom) * 100 }
    }),
    landlord: { shares: landlord.shares, total: totalOf(landlord) },
  }
}

// Buildings for comparisons. The same seed gives the same building.
export function randomBuilding(seed, year) {
  let state = seed * 7919 + 17
  const random = (limit) => (state = (state * 48271) % 2147483647) % limit
  const date = (offset) => new Date(Date.UTC(year, 0, 1 + offset)).toISOString().slice(0, 10)
  const flats = Array.from({ length: 1 + random(6) }, (_, index) => {
    const tenancies = []
    let day = [-400, -31, 0, 0, random(120)][random(5)]
    while (day < 380 && tenancies.length < 4) {
      const length = [random(60) + 1, random(200) + 1, 800][random(3)]
      const persons = [{ from: date(day), count: 1 + random(4) }]
      if (random(2)) persons.push({ from: date(day + 1 + random(length)), count: 1 + random(5) })
      const advances = [{ from: date(day).slice(0, 7), cents: 9000 + random(20000) }]
      if (random(2)) advances.push({ from: date(day + 32 + random(200)).slice(0, 7), cents: 9000 + random(20000) })
      tenancies.push({ tenant: `T${index}-${tenancies.length}`, from: date(day), to: length === 800 && random(2) ? null : date(day + length - 1), persons, advances })
      day += length + (random(2) ? 0 : random(50))
      if (tenancies.at(-1).to === null) break
    }
    if (random(2)) tenancies.reverse()
    return { id: String(index + 1), area: (2000 + random(9000)) / 100, tenancies }
  })
  const last = `${year}-12-31`
  const limits = () => {
    const [start, length] = [random(300), random(200)]
    const only = flats.filter(() => random(2)).map(({ id }) => id)
    return { ...(random(3) ? {} : { from: date(start), to: date(start + length) < last ? date(start + length) : last }), ...(random(3) || !only.length ? {} : { flats: only }) }
  }
  const costs = ['area', 'heating', 'person', 'flat', 'heating', 'area'].slice(0, 1 + random(6)).map((by, index) => ({ name: `Cost ${index + 1}`, cents: 1 + random(700_000), by, ...limits() }))
  const readings = ({ tenancies }) => {
    const dates = new Set([...tenancies.map(({ to }) => to).filter((to) => to?.startsWith(year) && random(3)), ...(random(2) ? [date(random(364))] : []), last])
    return [...dates].sort().map((each) => ({ date: each, units: 1 + random(4000) }))
  }
  return { flats, years: { [year]: { costs, meters: Object.fromEntries(flats.map((flat) => [flat.id, readings(flat)])) } } }
}
