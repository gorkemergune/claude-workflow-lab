import { endOfMonth, startOfMonth } from './lib/zone.mjs'
import { addUp } from './totals.mjs'

const happenedIn = (events, from, to) => events.filter(({ at }) => Date.parse(at) >= from && Date.parse(at) < to)

// The balance of every card at the start of a month.
export function openingBalances(events, month) {
  const totals = addUp(happenedIn(events, 0, startOfMonth(month)))
  return Object.fromEntries([...totals].map(([card, { topups, purchases }]) => [card, topups - purchases]))
}

// One statement for each card, sorted by card. A snapshot saves adding up all earlier events.
export function createStatements(events, month, snapshot) {
  const opening = openingBalances(events, month) // Late events aren't in the snapshot.
  const totals = addUp(happenedIn(events, startOfMonth(month), endOfMonth(month)))
  const cards = [...new Set([...Object.keys(opening), ...totals.keys()])].sort()
  return cards.map((card) => {
    const before = opening[card] ?? 0
    const { topups, purchases } = totals.get(card) ?? { topups: 0, purchases: 0 }
    return { card, opening: before, topups, purchases, closing: before + topups - purchases }
  })
}
