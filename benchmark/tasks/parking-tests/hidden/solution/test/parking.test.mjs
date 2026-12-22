import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parkingFee } from '../src/parking.mjs'

const MONDAY = '2026-11-02T08:00:00Z'
const after = (minutes, entry = MONDAY) => new Date(Date.parse(entry) + minutes * 60_000).toISOString()
const fee = (minutes, options = {}) => parkingFee({ entry: MONDAY, exit: after(minutes, options.entry), ...options })
const DAY = 24 * 60

test('the first 30 minutes are free', () => {
  assert.equal(fee(0), 0)
  assert.equal(fee(30), 0)
  assert.equal(fee(31), 300)
})

test('each started hour is charged', () => {
  assert.equal(fee(60), 300)
  assert.equal(fee(61), 600)
})

test('a day costs at most 24.00', () => {
  assert.equal(fee(7 * 60), 2100)
  assert.equal(fee(8 * 60), 2400)
  assert.equal(fee(12 * 60), 2400)
  assert.equal(fee(DAY), 2400)
  assert.equal(fee(DAY + 1), 2700)
  assert.equal(fee(2 * DAY + 60), 5100)
})

test('charging costs 20% less', () => {
  assert.equal(fee(60, { isCharging: true }), 240)
  assert.equal(fee(DAY, { isCharging: true }), 1920)
})

test('a lost ticket has a fixed price', () => {
  const saturday = '2026-11-07T08:00:00Z'
  assert.equal(fee(5, { hasLostTicket: true }), 4000)
  assert.equal(fee(60, { hasLostTicket: true, isCharging: true }), 4000)
  assert.equal(fee(60, { hasLostTicket: true, isMember: true, entry: saturday }), 4000)
})

test('members park free if they arrive on a weekend', () => {
  const [friday, saturday, sunday] = ['2026-11-06T23:00:00Z', '2026-11-07T00:00:00Z', '2026-11-08T23:00:00Z']
  assert.equal(fee(120, { isMember: true, entry: friday }), 600)
  assert.equal(fee(120, { isMember: true, entry: saturday }), 0)
  assert.equal(fee(120, { isMember: true, entry: sunday }), 0)
  assert.equal(fee(120, { entry: saturday }), 600)
})

test('impossible stays are errors', () => {
  assert.throws(() => fee(-1), RangeError)
  assert.throws(() => parkingFee({ entry: 'soon', exit: MONDAY }), TypeError)
  assert.throws(() => parkingFee({ entry: MONDAY, exit: 'later' }), TypeError)
})
