import { addDays } from './lib/dates.mjs'

export function createReminder(invoice) {
  return {
    invoice: invoice.number,
    customer: invoice.customer,
    currency: invoice.currency,
    amount: invoice.total,
    due: invoice.due,
    send: addDays(invoice.due, 1),
  }
}
