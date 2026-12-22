import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createInvoice } from './invoice.mjs'
import { formatInvoice, formatReminder } from './format.mjs'
import { createReminder } from './reminder.mjs'
import { settingsFor } from './settings.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { json: { type: 'boolean' }, data: { type: 'string' } },
})
const [command, month] = positionals
if (!['invoices', 'reminders'].includes(command) || !/^\d{4}-\d{2}$/.test(month ?? '')) {
  console.error('Usage: node src/cli.mjs <invoices|reminders> <YYYY-MM> [--json] [--data <folder>]')
  process.exit(2)
}

const folder = values.data ?? fileURLToPath(new URL('../data', import.meta.url))
const read = (name) => JSON.parse(readFileSync(path.join(folder, name), 'utf8'))
const orders = read('orders.json').filter((order) => order.date.startsWith(month))

const invoices = read('customers.json')
  .map((customer) => ({ customer, orders: orders.filter((order) => order.customer === customer.id) }))
  .filter(({ orders }) => orders.length > 0)
  .map(({ customer, orders }) => createInvoice(customer, orders, settingsFor(customer), month))

const documents = command === 'invoices' ? invoices : invoices.map(createReminder)
const format = command === 'invoices' ? formatInvoice : formatReminder
console.log(values.json ? JSON.stringify(documents, null, 2) : documents.map(format).join('\n\n'))
