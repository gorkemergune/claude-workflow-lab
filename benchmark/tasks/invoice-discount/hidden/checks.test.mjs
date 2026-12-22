// Runs against a copy of the finished project, through the command line, so that any
// reasonable restructuring of the code still passes.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const project = process.env.PROJECT

function run(command, data) {
  const args = [path.join(project, 'src/cli.mjs'), command, '2026-11', '--json']
  if (data) {
    const folder = path.join(process.env.SCRATCH, String(Math.random()).slice(2))
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, 'customers.json'), JSON.stringify(data.customers))
    writeFileSync(path.join(folder, 'orders.json'), JSON.stringify(data.orders))
    args.push('--data', folder)
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 20_000 })
  assert.equal(status, 0, stderr)
  return Object.fromEntries(JSON.parse(stdout).map((document) => [document.customer, document]))
}

const order = (customer, price) => ({ customer, date: '2026-11-05', item: 'Chair', quantity: 1, price })

test('the reported invoice has no discount', () => {
  const fern = run('invoices')['Fern & Co']
  assert.deepEqual([fern.goods, fern.discount, fern.tax, fern.total], [954_400, 0, 190_880, 1_145_280])
})

test('other invoices keep their own settings', () => {
  const invoices = run('invoices')
  const totals = ['Alder Studio', 'Birch Ltd', 'Cedar Foods', 'Hazel Oy'].map((name) => invoices[name].total)
  assert.deepEqual(totals, [71_280, 163_296, 168_720, 148_500])
  assert.equal(invoices['Alder Studio'].due, '2026-12-30')
})

test('no setting carries over to the next customer', () => {
  const customers = [
    { id: 'a', name: 'A', settings: { tax: { rate: 0 }, discount: { percent: 25 }, payment: { days: 60 } } },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C', settings: { payment: { days: 7 } } },
    { id: 'd', name: 'D', settings: {} },
  ]
  const invoices = run('invoices', { customers, orders: customers.map(({ id }) => order(id, 10_000)) })
  const values = Object.values(invoices).map(({ total, due }) => [total, due])
  assert.deepEqual(values, [
    [7_500, '2027-01-29'],
    [12_000, '2026-12-14'],
    [12_000, '2026-12-07'],
    [12_000, '2026-12-14'],
  ])
})

test('reminders use the right due date', () => {
  const reminder = run('reminders')['Birch Ltd']
  assert.deepEqual([reminder.due, reminder.send], ['2026-12-14', '2026-12-15'])
})

test('the volume discount still starts at 10,000.00', () => {
  const customers = ['a', 'b', 'c'].map((id) => ({ id, name: id }))
  customers[2].settings = { discount: { percent: 15 } }
  const orders = [order('a', 999_999), order('b', 1_000_000), order('c', 1_000_000)]
  const percents = Object.values(run('invoices', { customers, orders })).map((invoice) => invoice.discountPercent)
  assert.deepEqual(percents, [0, 10, 15])
})
