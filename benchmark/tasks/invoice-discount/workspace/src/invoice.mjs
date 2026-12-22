import { addDays, endOfMonth } from './lib/dates.mjs'
import { discountPercent } from './discount.mjs'

export function createInvoice(customer, orders, settings, month) {
  const lines = orders.map(({ item, quantity, price }) => ({ item, quantity, price, amount: quantity * price }))
  const goods = lines.reduce((sum, line) => sum + line.amount, 0)
  const percent = discountPercent(goods, settings.discount)
  const discount = Math.round((goods * percent) / 100)
  const net = goods - discount
  const tax = Math.round((net * settings.tax.rate) / 100)
  const date = endOfMonth(month)

  return {
    number: `${month}-${customer.id}`,
    customer: customer.name,
    currency: settings.currency,
    date,
    due: addDays(date, settings.payment.days),
    lines,
    goods,
    discountPercent: percent,
    discount,
    tax,
    total: net + tax,
  }
}
