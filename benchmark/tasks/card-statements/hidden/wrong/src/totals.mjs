// Adds up what was topped up and spent for each card. A void takes its purchase back.
export function addUp(events) {
  const cards = new Map()
  const purchases = new Map()
  const totalsOf = (card) => {
    if (!cards.has(card)) cards.set(card, { topups: 0, purchases: 0 })
    return cards.get(card)
  }
  for (const event of [...events].sort((one, other) => one.at.localeCompare(other.at))) {
    const totals = totalsOf(event.card)
    if (event.type === 'topup') totals.topups += event.cents
    if (event.type === 'purchase') {
      totals.purchases += event.cents
      purchases.set(`${event.terminal}/${event.seq}`, event)
    }
    if (event.type === 'void') {
      const purchase = purchases.get(`${event.terminal}/${event.voids}`)
      if (purchase) totals.purchases -= purchase.cents
    }
  }
  return cards
}
