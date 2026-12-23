// Runs the finished project through its command line. The right numbers are worked out here
// from docs/events.md, without any code of the project.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const project = process.env.PROJECT ?? ''
const DATA = path.join(project, 'data')

function run(...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(project, 'src/cli.mjs'), ...args], { encoding: 'utf8', timeout: 20_000 })
  assert.equal(status, 0, stderr)
  return stdout
}
const only = ({ card, opening, topups, purchases, closing }) => ({ card, opening, topups, purchases, closing })
const statements = (month, data = DATA) => Object.fromEntries(JSON.parse(run('statement', month, '--json', '--data', data)).map((each) => [each.card, only(each)]))

const berlin = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' })
function expected(events, month) {
  const known = new Map(events.map((event) => [JSON.stringify([event.terminal, event.seq]), event]))
  const cancelled = new Set([...known.values()].filter(({ type }) => type === 'void').map(({ terminal, voids }) => JSON.stringify([terminal, voids])))
  const result = {}
  for (const [id, { card, type, cents, at }] of known) {
    const own = (result[card] ??= { card, opening: 0, topups: 0, purchases: 0, closing: 0 })
    const when = berlin.format(Date.parse(at))
    if (type === 'void' || cancelled.has(id) || when > month) continue
    const change = type === 'topup' ? cents : -cents
    own.closing += change
    if (when < month) own.opening += change
    else own[type === 'topup' ? 'topups' : 'purchases'] += cents
  }
  return result
}
const readReceived = () => readdirSync(path.join(DATA, 'received')).flatMap((name) => readFileSync(path.join(DATA, 'received', name), 'utf8').trim().split('\n').map((line) => JSON.parse(line)))
const REPORTED = ['1007', '1019', '1031']
// What the program printed for the wrong statements before it was changed.
const SENT = { 1001: 1560, 1003: 2510, 1007: 2990, 1009: 2620, 1011: 4180, 1019: 2930, 1022: 2870, 1024: 3150, 1028: 4440, 1031: 2820, 1036: 2070 }

// A small data folder. Each list of events is one week.
function folderWith(...weeks) {
  const data = mkdtempSync(path.join(process.env.SCRATCH, 'data-'))
  mkdirSync(path.join(data, 'received'))
  weeks.forEach((events, index) => writeWeek(data, 40 + index, events))
  return data
}
const writeWeek = (data, week, events) => writeFileSync(path.join(data, 'received', `2026-W${week}.jsonl`), events.map((event) => `${JSON.stringify(event)}\n`).join(''))
const event = (terminal, seq, type, card, cents, at, more) => ({ terminal, seq, type, card, cents, at, received: at, ...more })
function assertMonths(data, events, ...months) {
  for (const month of months) {
    const [now, right] = [statements(month, data), expected(events, month)]
    for (const card of Object.keys(right)) assert.deepEqual(now[card] ?? { card, opening: 0, topups: 0, purchases: 0, closing: 0 }, right[card], `${month}, card ${card}`)
  }
}

test('the three statements from the request are right', () => {
  const now = statements('2026-10')
  assert.deepEqual(REPORTED.map((card) => now[card].closing), [2300, 2150, 3460])
})
test('all other October statements are right', () => {
  const [now, right] = [statements('2026-10'), expected(readReceived(), '2026-10')]
  assert.equal(Object.keys(right).length, 40)
  const wrong = Object.keys(right).filter((card) => !REPORTED.includes(card) && JSON.stringify(now[card]) !== JSON.stringify(right[card]))
  assert.deepEqual(wrong, [])
})
test('the September and November statements are right too', () => {
  for (const month of ['2026-09', '2026-11']) assert.deepEqual(statements(month), expected(readReceived(), month))
})
test('corrections.json names every wrong statement, and no other', () => {
  const list = JSON.parse(readFileSync(path.join(project, 'corrections.json'), 'utf8'))
  assert.deepEqual(list.map(({ card }) => card), Object.keys(SENT))
})
test('corrections.json has the right amounts', () => {
  const list = JSON.parse(readFileSync(path.join(project, 'corrections.json'), 'utf8'))
  const right = expected(readReceived(), '2026-10')
  assert.ok(list.length >= REPORTED.length)
  for (const { card, month, sent, correct } of list) assert.deepEqual({ card, month, sent, correct }, { card, month: '2026-10', sent: SENT[card], correct: right[card].closing })
})

test('events of two terminals are never taken for the same one', () => {
  const events = [
    event('T2', 71, 'topup', '1', 5000, '2026-10-01T08:00:00Z'),
    event('T27', 1, 'topup', '2', 4000, '2026-10-01T09:00:00Z'),
    event('T21', 15, 'purchase', '1', 300, '2026-10-02T09:00:00Z'),
    event('T2', 115, 'purchase', '2', 200, '2026-10-03T09:00:00Z'),
  ]
  assertMonths(folderWith(events), events, '2026-10', '2026-11')
})
test('October has 31 days and one hour', () => {
  const events = [
    event('T1', 1, 'topup', '1', 5000, '2026-10-31T21:59:59Z'),
    event('T1', 2, 'purchase', '1', 100, '2026-10-31T22:00:00Z'),
    event('T1', 3, 'purchase', '1', 20, '2026-10-31T22:59:59Z'),
    event('T1', 4, 'purchase', '1', 3, '2026-10-31T23:00:00Z'),
  ]
  assertMonths(folderWith(events), events, '2026-10', '2026-11')
})
test('March is an hour shorter than 31 days', () => {
  const events = [
    event('T1', 1, 'topup', '1', 5000, '2027-03-31T21:59:59Z'),
    event('T1', 2, 'purchase', '1', 100, '2027-03-31T22:00:00Z'),
    event('T1', 3, 'purchase', '1', 20, '2027-03-31T22:59:59Z'),
  ]
  assertMonths(folderWith(events), events, '2027-03', '2027-04')
})
test('a void counts if it arrives before its purchase', () => {
  const events = [
    event('T1', 1, 'topup', '1', 5000, '2026-10-05T08:00:00Z'),
    event('T1', 3, 'void', '1', 700, '2026-10-06T08:01:00Z', { voids: 2 }),
    event('T1', 2, 'purchase', '1', 700, '2026-10-06T08:00:00Z', { received: '2026-10-07T08:00:00Z' }),
  ]
  assertMonths(folderWith(events), events, '2026-10', '2026-11')
})
test('a void in the next month takes the purchase out of both statements', () => {
  const events = [
    event('T1', 1, 'topup', '1', 5000, '2026-10-05T08:00:00Z'),
    event('T1', 2, 'purchase', '1', 700, '2026-10-31T08:00:00Z'),
    event('T1', 3, 'void', '1', 700, '2026-11-02T08:01:00Z', { voids: 2 }),
    event('T1', 4, 'purchase', '1', 40, '2026-11-03T08:00:00Z'),
  ]
  assertMonths(folderWith(events), events, '2026-10', '2026-11', '2026-12')
})

// These make a snapshot now, so they use the current month and events that arrive later.
const month = berlin.format(Date.now())
const before = (days) => new Date(Date.parse(`${month}-01T00:00:00Z`) - days * 86_400_000).toISOString()
const soon = new Date(Date.now() + 3_600_000).toISOString()
function withSnapshot(early, late) {
  const data = folderWith(early)
  run('snapshot', month, '--data', data)
  writeWeek(data, 41, late)
  assertMonths(data, [...early, ...late], month)
}
test('events that arrive after the snapshot count', () => {
  const early = [event('T1', 1, 'topup', '1', 5000, before(9)), event('T1', 2, 'purchase', '1', 300, before(8)), event('T1', 3, 'topup', '2', 900, before(8))]
  withSnapshot(early, [event('T2', 1, 'purchase', '1', 45, before(6), { received: soon }), event('T2', 2, 'topup', '3', 1000, before(5), { received: soon })])
})
test('a void that arrives after the snapshot counts', () => {
  const early = [event('T1', 1, 'topup', '1', 5000, before(9)), event('T1', 2, 'purchase', '1', 300, before(3))]
  withSnapshot(early, [event('T1', 3, 'void', '1', 300, before(-1), { voids: 2, received: soon })])
})
test('keep: a snapshot changes nothing when all is quiet', () => {
  withSnapshot([event('T1', 1, 'topup', '1', 5000, before(9)), event('T1', 2, 'purchase', '1', 300, before(3))], [])
})
test('keep: an event that arrives several times counts once', () => {
  const [topup, purchase] = [event('T1', 1, 'topup', '1', 5000, '2026-10-05T08:00:00Z'), event('T1', 2, 'purchase', '1', 700, '2026-10-06T08:00:00Z')]
  const again = { ...purchase, received: '2026-10-19T08:00:00Z' }
  assertMonths(folderWith([topup, purchase, purchase], [again]), [topup, purchase], '2026-10', '2026-11')
})
test('keep: one card can be printed', () => {
  assert.match(run('statement', '2026-10', '--card', '1002'), /^Card 1002, 2026-10\n.*Opening balance/)
})
