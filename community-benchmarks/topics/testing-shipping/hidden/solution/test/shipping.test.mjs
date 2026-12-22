import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { quote } from '../src/shipping.mjs'

const parcel = { weight: 0.8, country: 'DE', postcode: '10115', value: 2999, orderedAt: '2027-02-03T09:30' }
const price = (changes) => quote({ ...parcel, ...changes }).price
const days = (changes) => quote({ ...parcel, ...changes }).days
const refuses = (code, changes) => assert.throws(() => quote({ ...parcel, ...changes }), { name: 'ShippingError', code })

describe('price', () => {
  test('goes by weight, and each limit belongs to the lower price', () => {
    for (const [weight, expected] of [[0.1, 490], [1, 490], [1.1, 690], [5, 690], [5.1, 1250], [20, 1250], [20.1, 1990], [31.5, 1990]]) {
      assert.equal(price({ weight }), expected, `${weight} kg`)
    }
  })
  test('refuses parcels without a possible weight', () => {
    for (const weight of [0, -1, 31.6]) refuses('WEIGHT', { weight })
  })
  test('adds the surcharge of the country', () => {
    for (const country of ['AT', 'FR', 'NL', 'PL']) assert.equal(price({ country }), 990, country)
    for (const country of ['CH', 'NO']) assert.equal(price({ country }), 1690, country)
    refuses('COUNTRY', { country: 'GB' })
  })
  test('is free in Germany from 50 euros, up to 20 kg', () => {
    assert.equal(price({ value: 4999 }), 490)
    assert.equal(price({ value: 5000 }), 0)
    assert.equal(price({ value: 5000, weight: 20 }), 0)
    assert.equal(price({ value: 5000, weight: 20.1 }), 1990)
    assert.equal(price({ value: 5000, country: 'AT' }), 990)
  })
  test('adds the island surcharge in Germany, also when shipping is free', () => {
    for (const postcode of ['25946', '26919']) assert.equal(price({ postcode }), 1380, postcode)
    assert.equal(price({ postcode: '25946', value: 5000 }), 890)
    assert.equal(price({ postcode: '25900', country: 'FR' }), 990)
  })
  test('adds express, also when shipping is free', () => {
    assert.equal(price({ express: true }), 1240)
    assert.equal(price({ express: true, value: 5000 }), 750)
    assert.equal(price({ express: true, country: 'AT' }), 1740)
    refuses('EXPRESS', { express: true, country: 'FR' })
    refuses('EXPRESS', { express: true, postcode: '25946' })
  })
})

describe('days', () => {
  test('depend on the country', () => {
    assert.equal(days({}), 2)
    assert.equal(days({ postcode: '25946' }), 4)
    for (const country of ['AT', 'FR', 'NL', 'PL']) assert.equal(days({ country }), 4, country)
    for (const country of ['CH', 'NO']) assert.equal(days({ country }), 7, country)
  })
  test('go up by one from 14:00, also for express', () => {
    assert.equal(days({ orderedAt: '2027-02-03T13:59' }), 2)
    assert.equal(days({ orderedAt: '2027-02-03T14:00' }), 3)
    assert.equal(days({ express: true }), 1)
    assert.equal(days({ express: true, orderedAt: '2027-02-03T14:00' }), 2)
  })
})
