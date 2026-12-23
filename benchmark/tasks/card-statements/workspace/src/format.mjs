export const money = (cents) => (cents / 100).toFixed(2)

export function formatStatement({ card, opening, topups, purchases, closing }, month) {
  const row = (name, cents) => `  ${name.padEnd(16)}${money(cents).padStart(10)}`
  return [`Card ${card}, ${month}`, row('Opening balance', opening), row('Topped up', topups), row('Spent', -purchases), row('Closing balance', closing)].join('\n')
}
