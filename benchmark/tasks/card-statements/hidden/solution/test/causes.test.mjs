import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { readEvents } from '../src/received.mjs'
import { createSnapshot } from '../src/snapshots.mjs'
import { createStatements } from '../src/statement.mjs'

const event = (terminal, seq, type, cents, at, more) => ({ terminal, seq, type, card: '1001', cents, at, received: at, ...more })
const closing = (events, month, snapshot) => createStatements(events, month, snapshot)[0].closing

test('terminal T1 with 1466 is not terminal T11 with 466', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'cards-'))
  const events = [event('T11', 466, 'topup', 1000, '2026-10-01T08:00:00Z'), event('T1', 1466, 'topup', 500, '2026-10-02T08:00:00Z')]
  writeFileSync(path.join(folder, '2026-W40.jsonl'), events.map((each) => JSON.stringify(each)).join('\n'))
  assert.equal(readEvents(folder).length, 2)
  rmSync(folder, { recursive: true })
})

test('months in which the clocks change have their real length', () => {
  const events = [event('T1', 1, 'topup', 1000, '2026-10-31T22:30:00Z'), event('T1', 2, 'topup', 500, '2027-03-31T22:30:00Z')]
  assert.deepEqual([closing(events, '2026-10'), closing(events, '2027-03'), closing(events, '2027-04')], [1000, 1000, 1500])
})

test('a void counts whenever it arrives and happens', () => {
  const [topup, purchase, cancelled] = [event('T1', 1, 'topup', 1000, '2026-10-01T08:00:00Z'), event('T1', 2, 'purchase', 300, '2026-10-31T09:00:00Z'), event('T1', 3, 'void', 300, '2026-11-02T09:00:00Z', { voids: 2 })]
  assert.deepEqual([closing([topup, purchase, cancelled], '2026-10'), closing([cancelled, topup, purchase], '2026-11')], [1000, 1000])
})

test('events that arrive after a snapshot still count', () => {
  const early = [event('T1', 1, 'topup', 1000, '2026-09-01T08:00:00Z'), event('T1', 2, 'purchase', 300, '2026-09-30T09:00:00Z')]
  const snapshot = createSnapshot(early, '2026-10', new Date('2026-10-01T01:00:00Z'))
  const late = [event('T2', 1, 'purchase', 200, '2026-09-29T08:00:00Z', { received: '2026-10-04T08:00:00Z' }), event('T1', 3, 'void', 300, '2026-10-01T08:00:00Z', { voids: 2 })]
  assert.equal(closing([...early, ...late], '2026-10', snapshot), 800)
})
