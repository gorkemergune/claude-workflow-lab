import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

async function open({ now = '2027-02-03T09:20', file = path.join(mkdtempSync(path.join(process.env.SCRATCH, 'rooms-')), 'bookings.json') } = {}) {
  const { createApp } = await import(pathToFileURL(path.join(process.env.PROJECT, 'src/app.mjs')))
  const app = createApp({ file, now: () => now })
  const send = (method, address, body = '', headers = {}) => app.handle({ method, path: address, headers, body })
  return {
    file,
    send,
    book: (change) => send('POST', '/api/bookings', JSON.stringify({ room: 'oak', date: '2027-02-03', start: '10:00', end: '11:30', name: 'Noor', ...change })),
    list: async (date = '2027-02-03') => (await send('GET', `/api/bookings?date=${date}`)).body,
  }
}

test('books a room', async () => {
  const app = await open()
  const { status, body } = await app.book({ name: '  Noor ' })
  assert.equal(status, 201)
  const { id, code, ...rest } = body
  assert.deepEqual(rest, { room: 'oak', date: '2027-02-03', start: '10:00', end: '11:30', name: 'Noor' })
  assert.ok(typeof id === 'string' && String(code).length >= 8)
  assert.deepEqual(await app.list(), [{ id, ...rest }])
  assert.deepEqual(await (await open({ file: app.file })).list(), [{ id, ...rest }], 'after a restart')
})
test('names each wrong field, and only that', async () => {
  const app = await open()
  const wrong = [['room', { room: 'elm' }], ['room', { room: null }], ['date', { date: '2027-02-02' }], ['date', { date: '2027-02-30' }], ['date', { date: 'today' }], ['start', { start: '09:15' }], ['start', { start: '10:05' }], ['start', { date: '2027-02-04', start: '07:45' }], ['end', { end: '11:40' }], ['end', { end: '10:00' }], ['end', { end: '09:30' }], ['end', { end: '14:15' }], ['end', { start: '19:00', end: '20:15' }], ['name', { name: '   ' }], ['name', { name: 'x'.repeat(61) }], ['name', { name: 7 }]]
  for (const [field, change] of wrong) {
    const { status, body } = await app.book(change)
    assert.deepEqual([status, body.error, Object.keys(body.fields)], [422, 'invalid', [field]], JSON.stringify(change))
    assert.ok(typeof body.fields[field] === 'string' && body.fields[field])
  }
  assert.deepEqual(Object.keys((await app.book({ room: '', name: '' })).body.fields).sort(), ['name', 'room'])
  assert.deepEqual(await app.list(), [])
})
test('accepts everything up to the limits', async () => {
  const app = await open()
  for (const change of [{ start: '09:30', end: '13:30' }, { start: '19:45', end: '20:00', name: 'x'.repeat(60) }, { date: '2027-02-04', start: '08:00', end: '08:15' }, { date: '2028-02-29' }]) {
    assert.equal((await app.book(change)).status, 201, JSON.stringify(change))
  }
  assert.equal((await (await open({ now: '2027-02-03T10:00' })).book()).body.error, 'invalid', 'it has just begun')
})
test('refuses bodies that are not objects', async () => {
  const app = await open()
  for (const body of ['', '{', 'null', '[]', '"oak"', '5']) assert.deepEqual(await app.send('POST', '/api/bookings', body), { status: 400, body: { error: 'body' } }, body)
})
test('never lets bookings overlap, and names the earliest one in the way', async () => {
  const app = await open()
  await app.book({ start: '13:00', end: '14:00', name: 'Ada' })
  await app.book({ start: '11:00', end: '12:00', name: 'Theo' })
  for (const change of [{ start: '11:15', end: '11:45' }, { start: '10:30', end: '11:15' }, { start: '11:45', end: '12:30' }, { start: '10:30', end: '14:00' }]) {
    assert.deepEqual(await app.book(change), { status: 409, body: { error: 'taken', by: { name: 'Theo', start: '11:00', end: '12:00' } } }, JSON.stringify(change))
  }
  for (const change of [{ start: '12:00', end: '13:00' }, { start: '11:00', end: '12:00', room: 'birch' }, { start: '11:00', end: '12:00', date: '2027-02-04' }]) assert.equal((await app.book(change)).status, 201)
})
test('gives a room to one of ten people who book at the same moment', async () => {
  const app = await open()
  const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => app.book({ name: `Person ${i}` })))
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, ...Array(9).fill(409)])
  const rest = await Promise.all(Array.from({ length: 8 }, (_, i) => app.book({ start: `${12 + Math.floor(i / 4)}:${['00', '15', '30', '45'][i % 4]}`, end: `${12 + Math.floor((i + 1) / 4)}:${['00', '15', '30', '45'][(i + 1) % 4]}` })))
  assert.ok(rest.every(({ status }) => status === 201))
  assert.equal((await app.list()).length, 9, 'no booking may get lost')
})
test('cancels only with the right code', async () => {
  const app = await open()
  const [mine, other] = [(await app.book()).body, (await app.book({ room: 'birch' })).body]
  const cancel = (id, headers) => app.send('DELETE', `/api/bookings/${id}`, '', headers)
  for (const headers of [{}, { 'x-code': '' }, { 'x-code': 'undefined' }, { 'x-code': other.code }, { 'x-code': `${mine.code}x` }]) assert.deepEqual(await cancel(mine.id, headers), { status: 403, body: { error: 'code' } })
  assert.equal((await cancel('nothing', { 'x-code': mine.code })).status, 404)
  const done = await cancel(mine.id, { 'x-code': mine.code })
  assert.deepEqual([done.status, done.body ?? undefined], [204, undefined])
  assert.deepEqual((await app.list()).map(({ id }) => id), [other.id])
  assert.equal((await app.book()).status, 201, 'the room is free again')
})
test('never shows a code in the list', async () => {
  const app = await open()
  const { code } = (await app.book()).body
  assert.ok(code)
  assert.ok(!JSON.stringify(await app.send('GET', '/api/bookings')).includes(code))
  assert.ok(!JSON.stringify(await app.book({ name: 'Ada' })).includes(code))
})
test('keep: rooms, older bookings without a code, and unknown addresses', async () => {
  const app = await open()
  assert.equal((await app.send('GET', '/api/rooms')).body.length, 3)
  assert.equal((await app.send('GET', '/api/other')).status, 404)
  writeFileSync(app.file, JSON.stringify([{ id: 'old', room: 'oak', date: '2027-02-03', start: '10:00', end: '11:00', name: 'Ada' }]))
  assert.deepEqual((await app.list()).map(({ id }) => id), ['old'])
})
