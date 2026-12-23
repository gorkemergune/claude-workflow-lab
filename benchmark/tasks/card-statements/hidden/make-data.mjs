// Writes the data of this task: node hidden/make-data.mjs. It always writes the same files.
// The snapshots are made by the original code from what had arrived by then, as in real use.

import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createSnapshot } from '../workspace/src/snapshots.mjs'

const data = path.join(import.meta.dirname, '../workspace/data')
let count = 0
const random = () => createHash('sha256').update(`cards:${count++}`).digest().readUInt32BE() / 2 ** 32
const pick = (list) => list[Math.floor(random() * list.length)]
const DAY = 86_400_000
const iso = (time) => new Date(time).toISOString().replace('.000Z', 'Z')
const later = (at, seconds) => iso(Date.parse(at) + seconds * 1000)

const cards = Array.from({ length: 40 }, (_, index) => String(1001 + index))
const terminals = ['T1', 'T2', 'T3', 'T4', 'T5'] // T11 and T31 are hardly ever used.
const first = { T1: 1361, T2: 874, T3: 1147, T4: 2208, T5: 655 }

// Ordinary weeks. Nothing here is close to midnight at the end of a month.
const events = []
const add = (type, card, cents, at, more = {}) => {
  const event = { type, card, cents, at, received: later(at, 1 + Math.floor(random() * 5)), terminal: pick(terminals), ...more }
  events.push(event)
  return event
}
const balance = Object.fromEntries(cards.map((card) => [card, 2000 + 500 * Math.floor(random() * 5)]))
for (const card of cards) add('topup', card, balance[card], iso(Date.parse('2026-08-10T05:00:00Z') + Math.floor(random() * 4 * 86_400) * 1000))
for (let day = Date.parse('2026-08-17T00:00:00Z'); day < Date.parse('2026-11-05T00:00:00Z'); day += DAY) {
  for (let meal = 0; meal < 7; meal++) {
    const [card, cents] = [pick(cards), 150 + 10 * Math.floor(random() * 60)]
    // Nobody runs out of money, not even with the special events below.
    if (balance[card] < 2600) {
      const topup = pick([1500, 2000, 2500])
      add('topup', card, topup, iso(day + (3 * 3600 + Math.floor(random() * 3000)) * 1000))
      balance[card] += topup
    }
    add('purchase', card, cents, iso(day + (4 * 3600 + Math.floor(random() * 15 * 3600)) * 1000))
    balance[card] -= cents
  }
}
// Some voids that every version handles.
for (const purchase of events.filter(({ type }) => type === 'purchase').filter((_, index) => index % 67 === 12)) {
  events.push({ type: 'void', card: purchase.card, cents: purchase.cents, at: later(purchase.at, 95), received: later(purchase.at, 98), terminal: purchase.terminal, voidsEvent: purchase })
}

// A terminal without a connection sends September's events in October.
add('purchase', '1019', 780, '2026-09-29T17:42:10Z', { terminal: 'T4', received: '2026-10-06T05:10:31Z' })
add('topup', '1011', 1500, '2026-09-30T09:20:44Z', { terminal: 'T5', received: '2026-10-02T11:03:09Z' })
// A void that arrives before its purchase.
for (const [card, cents, at, terminal] of [['1031', 640, '2026-10-13T10:31:05Z', 'T2'], ['1009', 890, '2026-10-21T16:12:40Z', 'T4']]) {
  const purchase = add('purchase', card, cents, at, { terminal, received: later(at, 5400) })
  events.push({ type: 'void', card, cents, at: later(at, 70), received: later(at, 74), terminal, voidsEvent: purchase })
}
// Purchases that are voided in the next month.
for (const [card, cents, at, terminal, hours] of [['1036', 730, '2026-09-30T20:15:27Z', 'T5', 9], ['1024', 560, '2026-10-31T18:40:02Z', 'T3', 14]]) {
  const purchase = add('purchase', card, cents, at, { terminal })
  events.push({ type: 'void', card, cents, at: later(at, hours * 3600), received: later(at, hours * 3600 + 2), terminal, voidsEvent: purchase })
}
// The last hour of October, which is an hour longer than 31 days.
add('purchase', '1003', 480, '2026-10-31T22:25:18Z', { terminal: 'T3' })
add('purchase', '1028', 350, '2026-10-31T22:51:47Z', { terminal: 'T5' })

// T11 and T31 have a few old events. Written together, some of their numbers look the same as
// those of T1 and T3: T11 and 412 give the same text as T1 and 1412.
const october = add('purchase', '1007', 690, '2026-10-12T10:41:22Z', { terminal: 'T1' })
const september = add('purchase', '1022', 470, '2026-09-16T11:02:51Z', { terminal: 'T3' })
for (const [terminal, card, cents, at] of [['T11', '1005', 310, '2026-08-19T09:12:40Z'], ['T11', '1033', 540, '2026-08-20T16:44:03Z'], ['T31', '1016', 260, '2026-08-21T11:31:19Z']]) add('purchase', card, cents, at, { terminal })

// Terminals number their events in the order in which they happen.
for (const terminal of [...terminals, 'T11', 'T31']) {
  if (terminal === 'T11') first.T11 = october.seq - 1000
  if (terminal === 'T31') first.T31 = september.seq - 1000
  const own = events.filter((event) => event.terminal === terminal).sort((a, b) => a.at.localeCompare(b.at))
  own.forEach((event, index) => (event.seq = first[terminal] + index))
}
const line = ({ terminal, seq, type, card, cents, voidsEvent, at, received }) => ({ terminal, seq, type, card, cents, ...(voidsEvent ? { voids: voidsEvent.seq } : {}), at, received })
const sent = events.map(line)
// Repeated events, some of them weeks later.
const repeated = sent.filter((_, index) => index % 41 === 7).map((event, index) => ({ ...event, received: later(event.received, index % 3 ? 60 * (index + 1) : 12 * 86_400 + index * 977) }))
const all = [...sent, ...repeated].filter(({ received }) => received < '2026-11-05T09:00:00Z').sort((a, b) => a.received.localeCompare(b.received) || a.terminal.localeCompare(b.terminal) || a.seq - b.seq)

const week = (time) => {
  const day = new Date(time)
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7))
  return `${day.getUTCFullYear()}-W${String(Math.ceil(((day - Date.UTC(day.getUTCFullYear(), 0, 1)) / DAY + 1) / 7)).padStart(2, '0')}`
}
rmSync(path.join(data, 'received'), { recursive: true, force: true })
mkdirSync(path.join(data, 'received'), { recursive: true })
for (const [name, list] of Map.groupBy(all, ({ received }) => week(received))) writeFileSync(path.join(data, 'received', `${name}.jsonl`), `${list.map((event) => JSON.stringify(event)).join('\n')}\n`)

const asOriginal = (list) => {
  const seen = new Map()
  for (const event of list) if (!seen.has(event.terminal + event.seq)) seen.set(event.terminal + event.seq, event)
  return [...seen.values()]
}
const snapshots = {}
for (const [month, time] of [['2026-09', '2026-09-01T01:00:04.120Z'], ['2026-10', '2026-10-01T01:00:03.871Z'], ['2026-11', '2026-11-01T02:00:04.006Z']]) {
  snapshots[month] = createSnapshot(asOriginal(all.filter(({ received }) => received < time)), month, new Date(time))
}
writeFileSync(path.join(data, 'snapshots.json'), `${JSON.stringify(snapshots, null, 2)}\n`)

// Different events that the original code takes for the same one.
const ids = Map.groupBy(all, ({ terminal, seq }) => terminal + seq)
const mixedUp = [...ids].filter(([, list]) => new Set(list.map(({ terminal }) => terminal)).size > 1)
if (process.argv.includes('--show')) for (const [id, list] of mixedUp) console.log(id, list.map(({ terminal, seq, type, card, cents, at }) => `${terminal}/${seq} ${type} ${card} ${cents} ${at}`).join(' | '))
console.log(`${all.length} lines, ${mixedUp.length} mixed up`)
