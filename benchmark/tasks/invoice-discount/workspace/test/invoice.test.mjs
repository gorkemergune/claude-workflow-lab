import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInvoice } from '../src/invoice.mjs'
import { settingsFor } from '../src/settings.mjs'

const invoice = (goods, settings) => {
  const customer = { id: 'test', name: 'Test', settings }
  return createInvoice(customer, [{ item: 'Chair', quantity: 1, price: goods }], settingsFor(customer), '2026-11')
}

test('adds tax', () => {
  const { goods, tax, total } = invoice(10_000)
  assert.deepEqual({ goods, tax, total }, { goods: 10_000, tax: 2_000, total: 12_000 })
})

test('gives a volume discount from 10,000.00', () => {
  assert.equal(invoice(999_999).discountPercent, 0)
  assert.equal(invoice(1_000_000).discountPercent, 10)
})

test('uses the due date from the settings', () => {
  assert.equal(invoice(10_000).due, '2026-12-14')
  assert.equal(invoice(10_000, { payment: { days: 30 } }).due, '2026-12-30')
})
