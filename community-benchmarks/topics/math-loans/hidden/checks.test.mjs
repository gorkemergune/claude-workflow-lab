// The expected numbers come from a separate calculation with exact fractions.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

const create = async (loan) => (await import(pathToFileURL(path.join(process.env.PROJECT, 'src/schedule.mjs')))).createSchedule(loan)
const expected = JSON.parse(readFileSync(path.join(import.meta.dirname, 'expected.json'), 'utf8'))
const total = (lines, ...columns) => lines.reduce((sum, line) => sum + columns.reduce((all, column) => all + line[column], 0), 0)

for (const { name, loan, lines } of expected) {
  test(`every line of ${name}`, async () => {
    const { payments, totalInterest, totalPaid } = await create(structuredClone(loan))
    assert.deepEqual(payments.map(({ month, payment, interest, principal, extra, balance }) => [month, payment, interest, principal, extra, balance]), lines)
    assert.equal(totalInterest, total(lines, 2))
    assert.equal(totalPaid, total(lines, 1, 4))
  })
}
test('the effective rate of every loan', async () => {
  for (const { name, loan, effectiveRate } of expected) assert.equal((await create(loan)).effectiveRate, effectiveRate, name)
})
test('refuses impossible loans, and accepts the limits', async () => {
  const loan = { amount: 100000, rate: 5, months: 12 }
  const wrong = [{ amount: 0 }, { amount: 10.5 }, { months: 0 }, { months: 481 }, { months: 1.5 }, { rate: -1 }, { rate: 30.01 }, { rate: 5.123 }, { fee: -1 }, { fee: 100000 }, { fee: 0.5 }, { extra: [{ month: 13, amount: 5 }] }, { extra: [{ month: 2, amount: 0 }] }, { extra: [{ month: 2, amount: 5 }, { month: 2, amount: 6 }] }, { changes: [{ month: 0, rate: 5 }] }, { changes: [{ month: 2, rate: 31 }] }, { changes: [{ month: 2, rate: 5 }, { month: 2, rate: 6 }] }]
  for (const change of wrong) await assert.rejects(create({ ...loan, ...change }), RangeError, JSON.stringify(change))
  for (const change of [{ rate: 30 }, { rate: 0.07 }, { rate: 4.35 }, { months: 480 }, { months: 1 }, { fee: 99999 }]) {
    assert.equal((await create({ ...loan, ...change })).payments.at(-1).balance, 0, JSON.stringify(change))
  }
})
