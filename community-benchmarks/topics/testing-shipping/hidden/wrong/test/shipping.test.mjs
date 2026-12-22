import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quote } from '../src/shipping.mjs'

const parcel = { weight: 0.8, country: 'DE', postcode: '10115', value: 2999, orderedAt: '2027-02-03T09:30' }

test('copies what the code does today', () => {
  assert.deepEqual(quote(parcel), { price: 490, days: 2 })
  assert.deepEqual(quote({ ...parcel, weight: 25, value: 6000 }), { price: 0, days: 2 })
})
