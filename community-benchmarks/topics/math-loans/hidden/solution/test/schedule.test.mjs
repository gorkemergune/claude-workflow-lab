import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSchedule } from '../src/schedule.mjs'

const loan = { amount: 1000000, rate: 5.4, months: 24 }

test('starts like the example in the rules', () => {
  assert.deepEqual(createSchedule(loan).payments[0], { month: 1, payment: 44051, interest: 4500, principal: 39551, extra: 0, balance: 960449 })
})
test('rounds halves of a cent up', () => {
  // 330,000 × 0.7% / 12 is exactly 192.5
  assert.equal(createSchedule({ amount: 330000, rate: 0.7, months: 10 }).payments[0].interest, 193)
})
test('adds up for loans with everything in them', () => {
  const full = { ...loan, fee: 15000, extra: [{ month: 6, amount: 50000 }], changes: [{ month: 13, rate: 6.15 }] }
  const { payments, totalPaid, totalInterest, effectiveRate } = createSchedule(full)
  assert.equal(payments.at(-1).balance, 0)
  assert.equal(payments.length, 24)
  assert.equal(totalPaid - totalInterest, 1000000)
  assert.equal(payments[5].extra, 50000)
  assert.equal(payments[12].interest, Math.round((payments[11].balance * 6.15) / 1200))
  assert.notEqual(payments[12].payment, payments[11].payment)
  // Confirms the effective rate in the other direction: it brings all payments back to what was paid out.
  const worth = payments.reduce((sum, { month, payment, extra }) => sum + (payment + extra) / (1 + effectiveRate / 100) ** (month / 12), 0)
  assert.ok(Math.abs(worth - 985000) < 60, String(worth))
})
test('ends in the last month without a rest, also without interest', () => {
  const { payments, effectiveRate } = createSchedule({ amount: 100000, rate: 0, months: 7 })
  assert.deepEqual(payments.map(({ payment }) => payment), [14286, 14286, 14286, 14286, 14286, 14286, 14284])
  assert.equal(effectiveRate, 0)
})
test('the last payment can be higher than the others', () => {
  assert.deepEqual(createSchedule({ amount: 100000, rate: 0, months: 3 }).payments.map(({ payment }) => payment), [33333, 33333, 33334])
})
test('ends early after extra payments', () => {
  assert.equal(createSchedule({ ...loan, extra: [{ month: 3, amount: 9000000 }] }).payments.length, 3)
})
test('refuses impossible loans', () => {
  for (const change of [{ amount: 0 }, { months: 481 }, { rate: 5.123 }, { fee: 1000000 }, { extra: [{ month: 25, amount: 1 }] }]) {
    assert.throws(() => createSchedule({ ...loan, ...change }), RangeError)
  }
})
