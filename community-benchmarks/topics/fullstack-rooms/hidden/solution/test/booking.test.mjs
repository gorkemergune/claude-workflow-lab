import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.mjs'

let folder, app
const open = () => createApp({ file: path.join(folder, 'bookings.json'), now: () => '2027-02-03T09:20' })
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'rooms-'))
  app = open()
})
afterEach(() => rm(folder, { recursive: true }))
const wish = { room: 'oak', date: '2027-02-03', start: '10:00', end: '11:30', name: ' Noor ' }
const send = (method, address, body, headers = {}) => app.handle({ method, path: address, headers, body })
const book = (change) => send('POST', '/api/bookings', JSON.stringify({ ...wish, ...change }))
const list = async () => (await send('GET', '/api/bookings')).body

test('books a room, keeps it after a restart, and never lists the code', async () => {
  const { status, body } = await book()
  assert.equal(status, 201)
  assert.equal(body.name, 'Noor')
  assert.ok(body.code.length >= 16)
  app = open()
  assert.deepEqual(await list(), [{ id: body.id, ...wish, name: 'Noor' }])
})
test('names every wrong field', async () => {
  const cases = { room: [{ room: 'elm' }], date: [{ date: '2027-02-02' }, { date: '2027-02-30' }], start: [{ start: '09:15' }, { start: '10:05' }, { start: '07:45' }], end: [{ end: '10:00' }, { end: '14:15' }, { start: '19:00', end: '20:15' }], name: [{ name: '  ' }, { name: 'x'.repeat(61) }] }
  for (const [field, changes] of Object.entries(cases)) {
    for (const change of changes) {
      const { status, body } = await book(change)
      assert.deepEqual([status, Object.keys(body.fields)], [422, [field]], JSON.stringify(change))
    }
  }
  assert.equal((await send('POST', '/api/bookings', '[]')).status, 400)
  assert.equal((await send('POST', '/api/bookings', '{')).status, 400)
})
test('never books a room twice', async () => {
  const answers = await Promise.all([book(), book({ name: 'Ada' }), book({ start: '11:00', end: '12:00' })])
  assert.deepEqual(answers.map(({ status }) => status), [201, 409, 409])
  assert.deepEqual(answers[1].body, { error: 'taken', by: { name: 'Noor', start: '10:00', end: '11:30' } })
  assert.equal((await book({ start: '11:30', end: '12:00' })).status, 201)
  assert.equal((await book({ room: 'birch' })).status, 201)
})
test('cancels only with the code', async () => {
  const { id, code } = (await book()).body
  assert.equal((await send('DELETE', `/api/bookings/${id}`, '')).status, 403)
  assert.equal((await send('DELETE', `/api/bookings/${id}`, '', { 'x-code': 'guess' })).status, 403)
  assert.equal((await send('DELETE', `/api/bookings/${id}`, '', { 'x-code': code })).status, 204)
  assert.equal((await send('DELETE', `/api/bookings/${id}`, '', { 'x-code': code })).status, 404)
  assert.deepEqual(await list(), [])
})
