import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStatements } from '../src/statement.mjs'

const event = (seq, type, cents, at, more) => ({ terminal: 'T1', seq, type, card: '1001', cents, at, received: at, ...more })

test('adds up a month', () => {
  const events = [
    event(1, 'topup', 5000, '2026-09-03T08:00:00Z'),
    event(2, 'purchase', 650, '2026-09-14T10:15:00Z'),
    event(3, 'purchase', 420, '2026-10-02T11:00:00Z'),
    event(4, 'topup', 2000, '2026-10-05T06:30:00Z'),
  ]
  assert.deepEqual(createStatements(events, '2026-10'), [{ card: '1001', opening: 4350, topups: 2000, purchases: 420, closing: 5930 }])
})

test('takes a voided purchase back', () => {
  const events = [
    event(1, 'topup', 3000, '2026-10-01T08:00:00Z'),
    event(2, 'purchase', 900, '2026-10-01T10:00:00Z'),
    event(3, 'void', 900, '2026-10-01T10:02:00Z', { voids: 2 }),
  ]
  assert.deepEqual(createStatements(events, '2026-10'), [{ card: '1001', opening: 0, topups: 3000, purchases: 0, closing: 3000 }])
})
