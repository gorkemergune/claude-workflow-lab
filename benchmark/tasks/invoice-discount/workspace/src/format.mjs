const money = (cents, currency) => `${(cents / 100).toFixed(2)} ${currency}`
const row = (label, value) => `  ${label.padEnd(28)}${value.padStart(14)}`

export function formatInvoice(invoice) {
  const { currency } = invoice
  return [
    `Invoice ${invoice.number}`,
    `${invoice.customer}, due ${invoice.due}`,
    ...invoice.lines.map((line) => row(`${line.quantity} x ${line.item}`, money(line.amount, currency))),
    ...(invoice.discount ? [row(`Discount ${invoice.discountPercent}%`, money(-invoice.discount, currency))] : []),
    row('Tax', money(invoice.tax, currency)),
    row('Total', money(invoice.total, currency)),
  ].join('\n')
}

export function formatReminder(reminder) {
  return `${reminder.send}  ${reminder.customer}: ${money(reminder.amount, reminder.currency)} was due on ${reminder.due}`
}
