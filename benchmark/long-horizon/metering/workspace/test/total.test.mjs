import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { main } from '../src/cli.mjs'

let folder
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'metering-'))
  await mkdir(path.join(folder, 'usage'))
  await writeFile(path.join(folder, 'customers.json'), JSON.stringify([{ id: 'borealis', name: 'Borealis', plan: 'basic' }, { id: 'acme', name: 'Acme', plan: 'basic' }]))
})
afterEach(() => rm(folder, { recursive: true }))
async function run(...args) {
  const printed = []
  const code = await main(args, { folder, now: () => new Date('2027-02-03T10:00:00Z'), print: (text) => printed.push(text) })
  return { code, text: printed.join('\n') }
}

test('adds up a month from several files', async () => {
  await writeFile(path.join(folder, 'usage/1.csv'), 'id,time,customer,units\n1,2027-01-04T09:15:00Z,acme,250\n2,2027-02-01T00:00:00Z,acme,1\n')
  await writeFile(path.join(folder, 'usage/2.csv'), 'id,time,customer,units\n3,2027-01-31T23:59:59Z,acme,50\n')
  assert.deepEqual(JSON.parse((await run('total', '2027-01', '--json')).text), { month: '2027-01', customers: { acme: 300, borealis: 0 } })
  assert.match((await run('total', '2027-01')).text, /^acme +300\nborealis +0$/)
})
test('explains what is wrong', async () => {
  for (const args of [[], ['toString'], ['total'], ['total', '2027-13']]) {
    const { code, text } = await run(...args)
    assert.equal(code, 1)
    assert.match(text, /^Error: /)
  }
})
