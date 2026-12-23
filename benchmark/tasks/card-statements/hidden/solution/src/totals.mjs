export const idOf = ({ terminal, seq }) => `${terminal}/${seq}`

// The purchases that were cancelled. A void can arrive before its purchase, and it can
// happen in a later month, so this looks at everything that was received.
export function voidedPurchases(events) {
  return new Map(events.filter(({ type }) => type === 'void').map((event) => [`${event.terminal}/${event.voids}`, event]))
}

// Adds up what was topped up and spent for each card, without voided purchases.
export function addUp(events, voided) {
  const cards = new Map()
  for (const event of events) {
    if (!cards.has(event.card)) cards.set(event.card, { topups: 0, purchases: 0 })
    if (event.type === 'topup') cards.get(event.card).topups += event.cents
    if (event.type === 'purchase' && !voided.has(idOf(event))) cards.get(event.card).purchases += event.cents
  }
  return cards
}
