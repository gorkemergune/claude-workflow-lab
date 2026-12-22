import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.mjs'

let folder, app
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'rooms-'))
  app = createApp({ file: path.join(folder, 'bookings.json'), now: () => '2027-02-03T09:20' })
})
afterEach(() => rm(folder, { recursive: true }))
const get = (address) => app.handle({ method: 'GET', path: address, headers: {}, body: '' })

test('lists rooms', async () => assert.deepEqual((await get('/api/rooms')).body.map(({ id }) => id), ['oak', 'birch', 'willow']))
test('has no bookings at first', async () => assert.deepEqual(await get('/api/bookings'), { status: 200, body: [] }))
test('lists the bookings of a day in order', async () => {
  const booking = (id, date, start) => ({ id, room: 'oak', date, start, end: '19:00', name: 'Ada', code: 'secret' })
  await writeFile(path.join(folder, 'bookings.json'), JSON.stringify([booking('b', '2027-02-03', '18:00'), booking('a', '2027-02-03', '08:00'), booking('c', '2027-02-04', '08:00')]))
  const { body } = await get('/api/bookings?date=2027-02-03')
  assert.deepEqual(body.map(({ id }) => id), ['a', 'b'])
  assert.ok(!JSON.stringify(body).includes('secret'))
})
