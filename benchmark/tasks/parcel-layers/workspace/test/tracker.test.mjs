import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url))
let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'parcels-'))))
afterEach(() => rmSync(folder, { recursive: true }))
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args, '--data', folder], { encoding: 'utf8' })
  return { status, stdout, stderr }
}

test('follows a parcel to the door', () => {
  assert.equal(run('register', 'P-1', '--to', 'Mia Holm', '--email', 'mia@localhost', '--weight', '2300', '--at', '2027-02-02T09:00:00Z').stdout, 'Registered P-1: 2.3 kg, 5.90\n')
  assert.equal(run('scan', 'P-1', 'hub', '--at', '2027-02-03T08:15:00Z').stdout, 'P-1: At the hub, 1 message\n')
  run('scan', 'P-1', 'van', '--at', '2027-02-04T07:00:00Z')
  run('scan', 'P-1', 'delivered', '--at', '2027-02-04T11:42:00Z', '--note', 'at the front desk')
  assert.equal(
    run('show', 'P-1').stdout,
    ['P-1 for Mia Holm (2.3 kg)', '  2027-02-02 09:00  Registered', '  2027-02-03 08:15  At the hub', '  2027-02-04 07:00  Out for delivery', '  2027-02-04 11:42  Delivered - at the front desk', ''].join('\n'),
  )
  const texts = readFileSync(path.join(folder, 'outbox.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line).text)
  assert.equal(texts.at(-1), 'Your parcel P-1 was delivered at 11:42 (at the front desk).')
})

test('refuses a parcel that is already there', () => {
  run('register', 'P-1', '--to', 'Mia Holm')
  assert.deepEqual(run('register', 'P-1', '--to', 'Mia Holm'), { status: 1, stdout: '', stderr: 'Parcel P-1 already exists\n' })
})

test('lists parcels that are late', () => {
  run('register', 'P-1', '--to', 'Mia Holm', '--at', '2027-02-02T09:00:00Z')
  assert.deepEqual(run('overdue', '--at', '2027-02-08T08:00:00Z'), { status: 3, stdout: 'P-1        3 days late, registered\n', stderr: '' })
})
