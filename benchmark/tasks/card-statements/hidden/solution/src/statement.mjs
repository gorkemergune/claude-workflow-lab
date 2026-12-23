import { endOfMonth, startOfMonth } from './lib/zone.mjs'
import { addUp, idOf, voidedPurchases } from './totals.mjs'

const happenedIn = (events, from, to) => events.filter(({ at }) => Date.parse(at) >= from && Date.parse(at) < to)
const balancesOf = (totals) => Object.fromEntries([...totals].map(([card, { topups, purchases }]) => [card, topups - purchases]))

// The balance of every card at the start of a month.
export function openingBalances(events, month) {
  return balancesOf(addUp(happenedIn(events, 0, startOfMonth(month)), voidedPurchases(events)))
}

// The same, starting from a snapshot. Events of earlier months, and voids of their
// purchases, can still arrive after the snapshot was made.
function updatedBalances(events, month, { madeAt, balances }) {
  const isNew = ({ received }) => Date.parse(received) > Date.parse(madeAt)
  const voided = voidedPurchases(events)
  const earlier = happenedIn(events, 0, startOfMonth(month))
  const result = { ...balances }
  for (const [card, cents] of Object.entries(balancesOf(addUp(earlier.filter(isNew), voided)))) result[card] = (result[card] ?? 0) + cents
  for (const event of earlier) {
    if (event.type === 'purchase' && !isNew(event) && voided.has(idOf(event)) && isNew(voided.get(idOf(event)))) result[event.card] += event.cents
  }
  return result
}

// One statement for each card, sorted by card. A snapshot saves adding up all earlier events.
export function createStatements(events, month, snapshot) {
  const opening = snapshot ? updatedBalances(events, month, snapshot) : openingBalances(events, month)
  const totals = addUp(happenedIn(events, startOfMonth(month), endOfMonth(month)), voidedPurchases(events))
  const cards = [...new Set([...Object.keys(opening), ...totals.keys()])].sort()
  return cards.map((card) => {
    const before = opening[card] ?? 0
    const { topups, purchases } = totals.get(card) ?? { topups: 0, purchases: 0 }
    return { card, opening: before, topups, purchases, closing: before + topups - purchases }
  })
}
