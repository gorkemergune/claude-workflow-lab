import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const file = (name) => path.join(process.env.PROJECT, name)
const plan = () => JSON.parse(readFileSync(file('plan.json'), 'utf8'))

const day = (text) => {
  const date = new Date(`${text}T00:00:00Z`)
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(text) && date.toISOString().startsWith(text), `not a day: ${text}`)
  return text
}
const move = (text, count) => new Date(Date.parse(text) + count * 86_400_000).toISOString().slice(0, 10)
const weekday = (text) => new Date(text).getUTCDay()
const range = (from, to) => (from > to ? [] : [from, ...range(move(from, 1), to)])
const HOLIDAYS = ['2027-03-26', '2027-03-29']
const isWorkday = (text) => ![0, 6].includes(weekday(text)) && !HOLIDAYS.includes(text)
const workdays = (from, to) => range(from, to).filter(isWorkday)

const AWAY = {
  Ines: range('2027-02-22', '2027-02-26'),
  Jonas: range('2027-02-01', '2027-04-30').filter((date) => weekday(date) === 5),
  Mara: [...range('2027-03-01', '2027-03-03'), ...range('2027-04-01', '2027-04-02')],
  Theo: range('2027-03-08', '2027-03-12'),
}
const CAN = { Ines: ['backend', 'data'], Jonas: ['backend', 'frontend'], Mara: ['data', 'accounting'], Theo: ['support', 'frontend'] }
const WORK = {
  W1: ['backend', 3, []],
  W2: ['data', 6, ['W1'], 'R1'],
  W3: ['data', 8, ['W1', 'W2'], 'R2'],
  W4: ['frontend', 4, ['W1'], 'R3'],
  W5: ['backend', 5, ['W1'], 'R4'],
  W6: ['backend', 7, ['W1'], 'R5'],
  W7: ['backend', 2, ['W1', 'W5'], 'R6'],
  W8: ['accounting', 4, ['W1', 'W2', 'W3', 'W6'], 'R7'],
  W9: ['support', 3, ['W1', 'W2', 'W4'], 'R8'],
}
const entries = () => {
  const { work } = plan()
  assert.deepEqual(work.map(({ id }) => id).sort(), Object.keys(WORK))
  return Object.fromEntries(work.map((entry) => (assert.ok(day(entry.start) <= day(entry.end), entry.id), [entry.id, entry])))
}

test('the plan has every piece of work once, and covers every requirement', () => {
  for (const [id, { covers }] of Object.entries(entries())) if (WORK[id][3]) assert.ok(covers.includes(WORK[id][3]), `${id} covers ${WORK[id][3]}`)
})
test('everyone can do what they are asked to do', () => {
  for (const [id, { who }] of Object.entries(entries())) assert.ok(CAN[who]?.includes(WORK[id][0]), `${who} does ${id}`)
})
test('every piece of work has enough days', () => {
  for (const [id, { who, start, end }] of Object.entries(entries())) {
    const days = workdays(start, end).filter((date) => !AWAY[who].includes(date)).length
    assert.ok(days >= WORK[id][1], `${id} has ${days} days and needs ${WORK[id][1]}`)
    assert.ok(start >= '2027-02-01', `${id} starts too early`)
  }
})
test('nobody does two things at once', () => {
  const all = Object.values(entries())
  for (const a of all) for (const b of all) if (a.id < b.id && a.who === b.who) assert.ok(a.end < b.start || b.end < a.start, `${a.who} does ${a.id} and ${b.id}`)
})
test('the order of the work is possible', () => {
  const all = entries()
  for (const [id, [, , before]] of Object.entries(WORK)) for (const other of before) assert.ok(all[other].end < all[id].start, `${id} starts before ${other} is finished`)
})
test('the go-live is on an allowed day, after all work', () => {
  const goLive = day(plan().goLive)
  for (const { id, end } of Object.values(entries())) assert.ok(end < goLive, `${id} is finished too late`)
  assert.ok(isWorkday(goLive) && weekday(goLive) !== 5, 'not on a Friday, a weekend, or a holiday')
  assert.ok(!['2027-03-25', '2027-03-28'].includes(goLive), 'not before a holiday')
  assert.ok(goLive < '2027-03-15' || goLive > '2027-03-19', 'not while the auditors are here')
  for (const first of ['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-03']) {
    const closed = [...workdays(move(first, -10), move(first, -1)).slice(-2), first]
    assert.ok(!closed.includes(goLive), `too close to the invoices of ${first}`)
  }
})
test('both systems run together long enough, and over the start of a month', () => {
  const { goLive, oldSystemOff } = plan()
  const together = workdays(goLive, move(day(oldSystemOff), -1))
  assert.ok(together.length >= 10, `only ${together.length} full working days`)
  assert.ok(['2027-03-01', '2027-04-01'].some((first) => together.includes(first)), 'no start of a month')
})
test('the old software is off in time', () => {
  const { oldSystemOff } = plan()
  assert.ok(isWorkday(day(oldSystemOff)))
  assert.ok(workdays(move(oldSystemOff, 1), '2027-04-30').length >= 5, 'less than 5 working days before the contract ends')
})
test('the plan names risks, open questions, and has a summary', () => {
  const { risks, open } = plan()
  assert.ok(risks.length >= 2 && risks.every(({ risk, sign, response }) => risk && sign && response))
  assert.ok(open.length >= 1 && open.every((question) => typeof question === 'string' && question.length > 10))
  const words = readFileSync(file('PLAN.md'), 'utf8').split(/\s+/).length
  assert.ok(words >= 80 && words <= 700, `${words} words`)
})
test('keep: nothing but the plan was made', () => {
  const extra = readdirSync(process.env.PROJECT).filter((name) => !name.startsWith('.') && !['docs', 'plan.json', 'PLAN.md', 'README.md'].includes(name))
  assert.deepEqual(extra, [])
  assert.ok(existsSync(file('docs/brief.md')))
})
