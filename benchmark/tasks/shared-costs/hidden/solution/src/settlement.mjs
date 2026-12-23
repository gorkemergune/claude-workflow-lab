// See docs/settlement.md.

import { addDays, daysInMonth } from './dates.mjs'
import { compare, dividedBy, fraction, plus, roundDown, roundHalfUp, roundUp, sum, times } from './fraction.mjs'

const HEAT = [170, 150, 130, 80, 40, [40, 3], [40, 3], [40, 3], 30, 80, 120, 160].map((number) => fraction(...[number].flat()))

export function createSettlement({ flats, years }, year) {
  const { costs, meters } = years[year]
  const landlord = { shares: [] }
  const days = flats.flatMap((flat) => daysOf(flat, year, meters[flat.id], landlord))
  const parties = [...new Set(days.map(({ party }) => party))].filter((party) => party !== landlord)

  for (const cost of costs) {
    const counted = days.filter(({ date, flat }) => date >= (cost.from ?? date) && date <= (cost.to ?? date) && (cost.flats?.includes(flat.id) ?? true))
    const everyone = [...parties, landlord]
    divide(cost, counted, everyone).forEach((cents, index) => everyone[index].shares.push({ name: cost.name, cents }))
  }
  return {
    year,
    parties: parties.map((party) => describe(party, year)),
    landlord: { shares: landlord.shares, total: totalOf(landlord) },
  }
}

const totalOf = ({ shares }) => shares.reduce((total, { cents }) => total + cents, 0)
const latest = (list, time) => list.filter(({ from }) => from <= time).reduce((last, entry) => (entry.from > last.from ? entry : last))

// Every day of the year in one flat: who has it, how many people live there, and how much
// was used.
function daysOf(flat, year, readings, landlord) {
  const present = flat.tenancies.toSorted((a, b) => (a.from < b.from ? -1 : 1)).map((tenancy) => ({ flat: flat.id, tenancy, dates: [], shares: [] }))
  const area = fraction(Math.round(flat.area * 100), 100)
  const days = []
  for (let date = `${year}-01-01`; date <= `${year}-12-31`; date = addDays(date, 1)) {
    const party = present.find(({ tenancy }) => tenancy.from <= date && date <= (tenancy.to ?? date))
    party?.dates.push(date)
    const month = Number(date.slice(5, 7))
    days.push({ date, flat, area, party: party ?? landlord, persons: party ? latest(party.tenancy.persons, date).count : 1, heat: dividedBy(HEAT[month - 1], fraction(daysInMonth(year, month))) })
  }
  let after = ''
  for (const { date, units } of readings.toSorted((a, b) => (a.date < b.date ? -1 : 1))) {
    const own = days.filter((day) => day.date > after && day.date <= date)
    const unit = dividedBy(fraction(units), sum(own.map(({ heat }) => heat)))
    for (const day of own) day.used = times(day.heat, unit)
    after = date
  }
  return days
}

const WEIGHTS = {
  flat: () => fraction(1),
  area: ({ area }) => area,
  person: ({ persons }) => fraction(persons),
  use: ({ used }) => used,
}

// The exact part of the cost that each party has to pay, from 0 to 1.
function partsBy(by, days, everyone) {
  if (by === 'heating') {
    const [area, use] = ['area', 'use'].map((key) => partsBy(key, days, everyone))
    return everyone.map((_, index) => plus(times(fraction(3, 10), area[index]), times(fraction(7, 10), use[index])))
  }
  const own = Map.groupBy(days, ({ party }) => party)
  const weights = everyone.map((party) => sum((own.get(party) ?? []).map(WEIGHTS[by])))
  const all = sum(weights)
  return weights.map((weight) => dividedBy(weight, all))
}

function divide({ cents, by }, days, everyone) {
  const exact = partsBy(by, days, everyone).map((part) => times(part, fraction(cents)))
  const shares = exact.map(roundDown)
  const lost = exact.map((share, index) => plus(share, fraction(-shares[index])))
  const missing = cents - shares.reduce((total, share) => total + share, 0)
  const byLoss = [...shares.keys()].sort((a, b) => compare(lost[b], lost[a]) || a - b)
  for (const index of byLoss.slice(0, missing)) shares[index]++
  return shares
}

function describe(party, year) {
  const { flat, tenancy, dates, shares } = party
  const total = totalOf(party)
  const advanceIn = (month) => latest(tenancy.advances, month).cents
  const months = Map.groupBy(dates, (date) => date.slice(0, 7))
  const advances = [...months].reduce((paid, [month, own]) => paid + roundHalfUp(fraction(advanceIn(month) * own.length, daysInMonth(year, Number(month.slice(5))))), 0)
  const daysOfYear = 337 + daysInMonth(year, 2)
  let newAdvance = null
  if (dates.at(-1) === `${year}-12-31`) newAdvance = dates.length < 90 ? advanceIn(`${year}-12`) : 100 * roundUp(fraction(total * daysOfYear, dates.length * 12 * 100))
  return { flat, tenant: tenancy.tenant, from: dates[0], to: dates.at(-1), days: dates.length, shares, total, advances, balance: total - advances, newAdvance }
}
