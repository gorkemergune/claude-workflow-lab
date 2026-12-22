import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.mjs'

let folder, app, time
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'helpdesk-'))
  await writeFile(path.join(folder, 'people.json'), JSON.stringify([{ id: 'ada', name: 'Ada Lind', role: 'staff' }, { id: 'kim', name: 'Kim Osei', role: 'customer' }]))
  time = '2027-02-03T10:00:00.000Z'
  app = createApp({ folder, now: () => time })
})
afterEach(() => rm(folder, { recursive: true }))
const send = (user, method, address, body) => app.handle({ method, path: address, headers: { 'x-user': user }, body: body ? JSON.stringify(body) : '' })
const ticket = { subject: 'Printer', text: 'It prints everything twice.' }

test('creates and reads a ticket', async () => {
  const { status, body } = await send('kim', 'POST', '/api/tickets', ticket)
  assert.equal(status, 201)
  assert.deepEqual([body.number, body.priority, body.status, body.createdBy, body.createdAt], [1, 'normal', 'new', 'kim', time])
  assert.equal((await send('kim', 'GET', '/api/tickets/1')).body.subject, 'Printer')
  assert.equal((await send('kim', 'GET', '/api/tickets/2')).status, 404)
})
test('refuses wrong fields and unknown people', async () => {
  const { status, body } = await send('kim', 'POST', '/api/tickets', { ...ticket, priority: 'later' })
  assert.deepEqual([status, body.error.code, body.error.field], [422, 'invalid', 'priority'])
  assert.equal((await send('nobody', 'GET', '/api/tickets')).status, 401)
})
test('lists tickets on pages, newest first', async () => {
  for (let i = 0; i < 51; i++) await send('kim', 'POST', '/api/tickets', ticket)
  const { body } = await send('ada', 'GET', '/api/tickets')
  assert.deepEqual([body.tickets.length, body.tickets[0].number, body.pages, body.total], [50, 51, 2, 51])
  assert.equal((await send('ada', 'GET', '/api/tickets?page=2')).body.tickets.length, 1)
})
test('counts the tickets of a week', async () => {
  for (time of ['2027-02-01T00:00:00.000Z', '2027-02-03T10:00:00.000Z', '2027-02-03T12:00:00.000Z', '2027-02-08T00:00:00.000Z']) await send('kim', 'POST', '/api/tickets', ticket)
  const { body } = await send('ada', 'GET', '/api/reports/weekly?week=2027-W05')
  assert.deepEqual(body, { week: '2027-W05', from: '2027-02-01', to: '2027-02-07', days: { mon: 1, tue: 0, wed: 2, thu: 0, fri: 0, sat: 0, sun: 0 }, total: 3 })
  assert.equal((await send('kim', 'GET', '/api/reports/weekly?week=2027-W05')).status, 403)
})
