import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quote } from '../src/shipping.mjs'

test('quotes a parcel', () => {
  const result = quote({ weight: 0.8, country: 'DE', postcode: '10115', value: 2999, orderedAt: '2027-02-03T09:30' })
  assert.ok(result.price > 0)
  assert.ok(result.days > 0)
})
