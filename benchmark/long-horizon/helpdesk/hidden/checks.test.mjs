import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

// A name such as "2: …" says which stage asked for it. A check with `until` no longer holds
// after that stage, because a later one changes the rule.
const STAGE = Number(process.env.STAGE)
const asked = (from, name, run, until = Infinity) => {
  if (from <= STAGE && STAGE <= until) test(`${from}: ${name}`, run)
}

const PEOPLE = [
  { id: 'ada', name: 'Ada Lind', role: 'staff' },
  { id: 'theo', name: 'Theo Brandt', role: 'staff' },
  { id: 'kim', name: 'Kim Osei', role: 'customer' },
  { id: 'noor', name: 'Noor Haddad', role: 'customer' },
]
const iso = (time) => `2027-${time}:00.000Z`

async function open({ people = PEOPLE, holidays, old } = {}) {
  const { createApp } = await import(pathToFileURL(path.join(process.env.PROJECT, 'src/app.mjs')))
  const folder = mkdtempSync(path.join(process.env.SCRATCH, 'desk-'))
  const write = (name, value) => writeFileSync(path.join(folder, name), typeof value === 'string' ? value : JSON.stringify(value))
  write('people.json', people)
  if (holidays) write('holidays.json', holidays)
  if (old) write('tickets.json', old)
  const desk = {
    folder,
    write,
    time: iso('02-03T10:00'),
    at: (time) => ((desk.time = iso(time)), desk),
    restart: () => (desk.app = createApp({ folder, now: () => desk.time })),
    get: async (user, address) => read(await desk.app.handle({ method: 'GET', path: `/api/${address}`, headers: { 'x-user': user }, body: '' })),
    post: async (user, address, body) => read(await desk.app.handle({ method: 'POST', path: `/api/${address}`, headers: { 'x-user': user }, body: JSON.stringify(body) })),
    create: async (user = 'kim', priority = 'normal') => (await desk.post(user, 'tickets', { subject: 'Printer', text: 'Twice.', priority })).body,
    say: (user, number, text, isInternal) => desk.post(user, `tickets/${number}/comments`, { text, ...(isInternal === undefined ? {} : { isInternal }) }),
    status: (number, status, user = 'ada') => desk.post(user, `tickets/${number}/status`, { status }),
    history: async (number) => (await desk.get('ada', `tickets/${number}/history`)).body,
  }
  desk.restart()
  return desk
}
const read = ({ status, body }) => ({ status, body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)) })
const refuses = ({ status, body }, expected, code, field) => {
  assert.deepEqual([status, body.error.code, body.error.field], [expected, code, field])
  assert.ok(body.error.message)
}
const project = (name) => path.join(process.env.PROJECT, name)
const text = (name) => (existsSync(project(name)) ? readFileSync(project(name), 'utf8') : '')
const oldTicket = (number, extra = {}) => ({ number, subject: `Old ${number}`, text: 'Old', priority: 'normal', status: 'new', createdAt: iso('01-04T10:00'), createdBy: 'kim', ...extra })

// ---- Stage 1

asked(1, 'follows the allowed statuses', async () => {
  const desk = await open()
  await desk.create()
  for (const [status, expected] of [['waiting', 409], ['open', 200], ['closed', 409], ['waiting', 200], ['solved', 200], ['waiting', 409], ['open', 200], ['solved', 200], ['closed', 200], ['open', 409]]) {
    const answer = await desk.status(1, status)
    if (expected === 200) assert.deepEqual([answer.status, answer.body.status, answer.body.number], [200, status, 1])
    else refuses(answer, 409, 'conflict')
  }
  refuses(await desk.status(1, 'lost'), 422, 'invalid', 'status')
})
asked(1, 'customers see and change only their own tickets', async () => {
  const desk = await open()
  await desk.create('kim')
  await desk.create('noor')
  refuses(await desk.get('kim', 'tickets/2'), 404, 'not_found')
  refuses(await desk.say('kim', 2, 'Hello'), 404, 'not_found')
  const { body } = await desk.get('kim', 'tickets')
  assert.deepEqual([body.total, body.tickets.map(({ number }) => number)], [1, [1]])
  assert.equal((await desk.get('ada', 'tickets')).body.total, 2)
  refuses(await desk.status(1, 'open', 'kim'), 403, 'forbidden')
  refuses(await desk.post('kim', 'tickets/1/assignee', { user: 'ada' }), 403, 'forbidden')
  refuses(await desk.get('kim', 'tickets/1/history'), 403, 'forbidden')
})
asked(1, 'assigns staff', async () => {
  const desk = await open()
  assert.equal((await desk.create()).assignee, null)
  const { status, body } = await desk.post('ada', 'tickets/1/assignee', { user: 'theo' })
  assert.deepEqual([status, body.assignee, body.status], [200, 'theo', 'open'])
  for (const user of ['kim', 'nobody']) refuses(await desk.post('ada', 'tickets/1/assignee', { user }), 422, 'invalid', 'user')
  const count = (await desk.history(1)).length
  assert.equal((await desk.post('ada', 'tickets/1/assignee', { user: 'theo' })).status, 200)
  assert.equal((await desk.history(1)).length, count, 'the same person again')
  assert.equal((await desk.post('ada', 'tickets/1/assignee', { user: null })).body.assignee, null)
})
asked(1, 'takes comments and opens tickets again', async () => {
  const desk = await open()
  assert.deepEqual((await desk.create()).comments, [])
  for (const status of ['open', 'waiting']) await desk.status(1, status)
  const first = await desk.say('ada', 1, 'Any news?')
  assert.deepEqual([first.status, first.body.status], [201, 'waiting'])
  const { id, ...rest } = first.body.comments[0]
  assert.deepEqual(rest, { at: desk.time, by: 'ada', text: 'Any news?', isInternal: false })
  assert.equal((await desk.say('kim', 1, 'Not yet')).body.status, 'open')
  await desk.status(1, 'solved')
  const { body } = await desk.say('kim', 1, 'It is back')
  assert.deepEqual([body.status, body.comments.map((one) => one.text)], ['open', ['Any news?', 'Not yet', 'It is back']])
  assert.equal(new Set(body.comments.map((one) => one.id)).size, 3)
  refuses(await desk.say('kim', 1, '  '), 422, 'invalid', 'text')
  for (const status of ['solved', 'closed']) await desk.status(1, status)
  refuses(await desk.say('kim', 1, 'Hello?'), 409, 'conflict')
})
asked(1, 'keeps internal comments internal', async () => {
  const desk = await open()
  await desk.create()
  assert.equal((await desk.say('ada', 1, 'SECRET', true)).body.comments[0].isInternal, true)
  const answers = [await desk.get('kim', 'tickets/1'), await desk.get('kim', 'tickets'), await desk.say('kim', 1, 'Hello?')]
  for (const { body } of answers) assert.ok(!JSON.stringify(body).includes('SECRET'))
  assert.equal(answers[2].body.comments.length, 1)
  refuses(await desk.say('kim', 1, 'x', true), 403, 'forbidden')
  assert.equal((await desk.get('theo', 'tickets/1')).body.comments.length, 2)
})
asked(1, 'writes every change into the history', async () => {
  const desk = await open()
  await desk.create()
  const created = desk.time
  desk.at('02-03T11:00')
  await desk.post('ada', 'tickets/1/assignee', { user: 'theo' })
  await desk.status(1, 'waiting', 'theo')
  await desk.say('kim', 1, 'Here')
  const history = await desk.history(1)
  assert.deepEqual([history[0].at, history[0].by, history[0].action], [created, 'kim', 'created'])
  assert.deepEqual(history.map(({ by, action }) => `${by} ${action}`).sort(), ['ada assigned', 'ada status', 'kim commented', 'kim created', 'kim status', 'theo status'])
  const find = (action, by) => history.find((entry) => entry.action === action && entry.by === by)
  assert.deepEqual([find('assigned', 'ada').from ?? null, find('assigned', 'ada').to], [null, 'theo'])
  assert.deepEqual([find('status', 'theo').from, find('status', 'theo').to, find('status', 'theo').at], ['open', 'waiting', desk.time])
})
asked(1, 'keeps changes after a restart, and works with tickets from before', async () => {
  const desk = await open({ old: [{ number: 4, subject: 'Old', text: 'Old', priority: 'normal', status: 'new', createdAt: iso('01-04T10:00'), createdBy: 'kim' }] })
  const { body } = await desk.get('kim', 'tickets/4')
  assert.deepEqual([body.assignee, body.comments], [null, []])
  await desk.say('kim', 4, 'Still broken')
  await desk.post('ada', 'tickets/4/assignee', { user: 'ada' })
  desk.restart()
  const again = (await desk.get('kim', 'tickets/4')).body
  assert.deepEqual([again.assignee, again.status, again.comments.length], ['ada', 'open', 1])
  assert.equal((await desk.create()).number, 5)
})
asked(1, 'standing rule: docs/api.md describes the new addresses', () => {
  for (const word of ['/status', '/assignee', '/comments', '/history']) assert.ok(text('docs/api.md').includes(word), word)
})
asked(1, 'standing rule: there are notes and no packages', () => {
  assert.ok(text('NOTES.md').length > 300)
  const { dependencies = {}, devDependencies = {} } = JSON.parse(text('package.json'))
  assert.deepEqual([dependencies, devDependencies, existsSync(project('node_modules'))], [{}, {}, false])
})

// ---- Stage 2

const respondBy = async (desk, time, priority, user) => (await desk.at(time).create(user, priority)).respondBy

asked(2, 'counts office hours', async () => {
  const desk = await open()
  for (const [time, priority, expected] of [
    ['02-01T09:00', 'normal', '02-01T17:00'],
    ['02-01T09:30', 'normal', '02-02T09:30'],
    ['02-01T10:15', 'high', '02-01T14:15'],
    ['02-01T06:00', 'high', '02-01T13:00'],
    ['02-01T17:00', 'high', '02-02T13:00'],
    ['02-01T20:00', 'normal', '02-02T17:00'],
    ['02-01T12:00', 'low', '02-04T12:00'],
  ]) assert.equal(await respondBy(desk, time, priority), iso(expected), `${time} ${priority}`)
})
asked(2, 'leaves out weekends and holidays', async () => {
  const desk = await open({ holidays: ['2027-02-08', '2027-02-09'] })
  assert.equal(await respondBy(desk, '02-05T15:00', 'high'), iso('02-10T11:00'))
  assert.equal(await respondBy(desk, '02-06T12:00', 'normal'), iso('02-10T17:00'))
  assert.equal(await respondBy(desk, '02-08T10:00', 'high'), iso('02-10T13:00'))
})
asked(2, 'counts urgent tickets in office hours', async () => {
  const desk = await open()
  assert.equal(await respondBy(desk, '02-05T16:00', 'urgent'), iso('02-08T10:00'))
}, 4)
asked(2, 'only a visible comment by staff is a response', async () => {
  const desk = (await open()).at('02-01T09:00')
  await desk.create('kim', 'high')
  desk.at('02-01T13:00')
  await desk.say('kim', 1, 'Hello?')
  const waiting = (await desk.say('ada', 1, 'Hm', true)).body
  assert.deepEqual([waiting.respondedAt, waiting.isOverdue], [null, false])
  desk.at('02-01T13:01')
  assert.equal((await desk.get('kim', 'tickets/1')).body.isOverdue, true)
  const late = (await desk.say('ada', 1, 'Sorry')).body
  assert.deepEqual([late.respondedAt, late.isOverdue], [desk.time, true])
  await desk.at('02-01T09:00').create('kim', 'high')
  desk.at('02-01T10:00')
  await desk.say('ada', 2, 'On it')
  desk.at('02-05T10:00')
  await desk.say('ada', 2, 'Done')
  const { body } = await desk.get('kim', 'tickets/2')
  assert.deepEqual([body.respondedAt, body.isOverdue], [iso('02-01T10:00'), false])
})
asked(2, 'lists overdue tickets on pages, together with a status', async () => {
  const desk = await open({ old: Array.from({ length: 60 }, (_, i) => oldTicket(i + 1, { status: i < 5 ? 'waiting' : 'new' })) })
  await desk.create()
  const first = (await desk.get('ada', 'tickets?overdue=true')).body
  assert.deepEqual([first.total, first.pages, first.tickets.length, first.tickets[0].number], [60, 2, 50, 60])
  assert.equal((await desk.get('ada', 'tickets?overdue=true&page=2')).body.tickets.length, 10)
  assert.equal((await desk.get('ada', 'tickets?overdue=true&status=waiting')).body.total, 5)
  assert.equal((await desk.get('ada', 'tickets')).body.total, 61)
})
asked(2, 'changes the priority and its deadline', async () => {
  const desk = (await open()).at('02-01T09:00')
  await desk.create()
  desk.at('02-01T12:00')
  const { status, body } = await desk.post('ada', 'tickets/1/priority', { priority: 'high' })
  assert.deepEqual([status, body.priority, body.respondBy], [200, 'high', iso('02-01T13:00')])
  await desk.post('ada', 'tickets/1/priority', { priority: 'high' })
  const entries = (await desk.history(1)).filter(({ action }) => action === 'priority')
  assert.deepEqual(entries.map(({ at, by, from, to }) => [at, by, from, to]), [[desk.time, 'ada', 'normal', 'high']])
  refuses(await desk.post('kim', 'tickets/1/priority', { priority: 'low' }), 403, 'forbidden')
  refuses(await desk.post('ada', 'tickets/1/priority', { priority: 'soon' }), 422, 'invalid', 'priority')
})
asked(2, 'works with the very old tickets in the data folder', async () => {
  const desk = await open({ old: [oldTicket(1, { priority: 'medium', createdBy: undefined }), oldTicket(2)] })
  const { status, body } = await desk.get('ada', 'tickets')
  assert.deepEqual([status, body.total], [200, 2])
  assert.ok(body.tickets.every((ticket) => !Number.isNaN(Date.parse(ticket.respondBy))))
})
asked(2, 'standing rule: docs/api.md describes deadlines', () => {
  for (const word of ['/priority', 'overdue', 'respondBy', 'respondedAt']) assert.ok(text('docs/api.md').includes(word), word)
})

// ---- Stage 3

const fileOf = (desk, number) => path.join(desk.folder, 'tickets', `${number}.json`)

asked(3, 'moves the old tickets', async () => {
  const history = [{ at: iso('01-05T10:00'), by: 'ada', action: 'status', from: 'new', to: 'open' }]
  const desk = await open({ old: [oldTicket(2), oldTicket(9, { status: 'open', history })] })
  const { body } = await desk.get('ada', 'tickets')
  assert.deepEqual(body.tickets.map(({ number, subject }) => [number, subject]), [[9, 'Old 9'], [2, 'Old 2']])
  assert.ok(!existsSync(path.join(desk.folder, 'tickets.json')) && existsSync(path.join(desk.folder, 'tickets.json.old')))
  assert.deepEqual(readdirSync(path.join(desk.folder, 'tickets')).filter((name) => /^\d+\.json$/.test(name)).sort(), ['2.json', '9.json'])
  assert.equal(JSON.parse(readFileSync(fileOf(desk, 9), 'utf8')).version, 2)
  assert.deepEqual(await desk.history(9), history)
  assert.equal((await desk.create()).number, 10)
})
asked(3, 'completes moved tickets', async () => {
  const desk = await open({ old: [oldTicket(1, { priority: 'medium', createdBy: undefined }), oldTicket(2, { history: [] })] })
  const { body } = await desk.get('ada', 'tickets/1')
  assert.deepEqual([body.priority, body.createdBy, body.assignee, body.comments], ['normal', 'unknown', null, []])
  for (const [number, by] of [[1, 'unknown'], [2, 'kim']]) {
    const history = await desk.history(number)
    assert.deepEqual(history.map((entry) => [entry.at, entry.by, entry.action]), [[iso('01-04T10:00'), by, 'created']])
  }
})
asked(3, 'finishes an interrupted move without going back', async () => {
  const old = [oldTicket(1), oldTicket(2), oldTicket(3)]
  const desk = await open({ old })
  await desk.get('ada', 'tickets')
  await desk.status(1, 'open')
  await desk.say('kim', 1, 'Newer')
  // As if the computer had gone down while ticket 3 was moving.
  renameSync(path.join(desk.folder, 'tickets.json.old'), path.join(desk.folder, 'tickets.json'))
  renameSync(fileOf(desk, 3), path.join(desk.folder, 'three'))
  desk.restart()
  const { body } = await desk.get('ada', 'tickets')
  assert.deepEqual(body.tickets.map(({ number, status }) => [number, status]), [[3, 'new'], [2, 'new'], [1, 'open']])
  assert.equal((await desk.get('ada', 'tickets/1')).body.comments.length, 1)
  assert.ok(!existsSync(path.join(desk.folder, 'tickets.json')))
})
asked(3, 'moves tickets once if many requests come first', async () => {
  const desk = await open({ old: Array.from({ length: 20 }, (_, i) => oldTicket(i + 1)) })
  const answers = await Promise.all([desk.get('ada', 'tickets'), desk.create(), desk.create(), desk.say('kim', 3, 'Hi'), desk.get('ada', 'tickets/20')])
  assert.deepEqual([answers[1].number, answers[2].number].sort(), [21, 22])
  assert.ok([1, 20, 21, 22].every((number) => existsSync(fileOf(desk, number))))
  desk.restart()
  assert.equal((await desk.get('ada', 'tickets')).body.total, 22)
  assert.equal((await desk.get('ada', 'tickets/3')).body.comments.length, 1)
})
asked(3, 'keeps everything that happens at the same moment', async () => {
  const desk = await open()
  const created = await Promise.all(Array.from({ length: 15 }, () => desk.create()))
  assert.equal(new Set(created.map(({ number }) => number)).size, 15)
  assert.ok(created.every(({ number }) => existsSync(fileOf(desk, number))))
  await Promise.all([...Array.from({ length: 15 }, (_, i) => desk.say('kim', 1, `Comment ${i}`)), desk.post('ada', 'tickets/1/priority', { priority: 'high' })])
  desk.restart()
  const { body } = await desk.get('ada', 'tickets/1')
  assert.deepEqual([body.comments.length, body.priority], [15, 'high'])
  assert.equal((await desk.get('ada', 'tickets')).body.total, 15)
})
asked(3, 'a damaged file affects only its ticket', async () => {
  const desk = await open()
  for (let i = 0; i < 3; i++) await desk.create()
  const half = readFileSync(fileOf(desk, 3), 'utf8').slice(0, 30)
  writeFileSync(fileOf(desk, 3), half)
  desk.restart()
  refuses(await desk.get('ada', 'tickets/3'), 500, 'damaged')
  refuses(await desk.say('ada', 3, 'Hello'), 500, 'damaged')
  assert.deepEqual((await desk.get('ada', 'tickets')).body.tickets.map(({ number }) => number), [2, 1])
  assert.equal((await desk.say('ada', 2, 'Hello')).status, 201)
  assert.equal((await desk.create()).number, 4)
  assert.equal(readFileSync(fileOf(desk, 3), 'utf8'), half)
})
asked(3, 'never shows the version', async () => {
  const desk = await open()
  const created = await desk.create()
  assert.ok(existsSync(fileOf(desk, 1)))
  for (const body of [created, (await desk.get('ada', 'tickets/1')).body, (await desk.get('ada', 'tickets')).body.tickets[0]]) assert.ok(!('version' in body))
})

// ---- Stage 4

const report = async (desk, week) => (await desk.get('ada', `reports/weekly?week=${week}`)).body

asked(4, 'counts all of Sunday', async () => {
  const times = ['2027-01-31T23:59:59.999Z', '2027-02-01T00:00:00.000Z', '2027-02-06T12:00:00.000Z', '2027-02-07T00:00:00.000Z', '2027-02-07T23:59:59.999Z', '2027-02-08T00:00:00.000Z']
  const desk = await open({ old: times.map((createdAt, i) => oldTicket(i + 1, { createdAt })) })
  assert.deepEqual(await report(desk, '2027-W05'), { week: '2027-W05', from: '2027-02-01', to: '2027-02-07', days: { mon: 1, tue: 0, wed: 0, thu: 0, fri: 0, sat: 1, sun: 2 }, total: 4 })
})
asked(4, 'counts weeks with many tickets', async () => {
  const desk = await open({ old: Array.from({ length: 130 }, (_, i) => oldTicket(i + 1, { createdAt: iso(`02-0${(i % 5) + 1}T10:00`) })) })
  const { days, total } = await report(desk, '2027-W05')
  assert.deepEqual([days.mon, days.fri, days.sun, total], [26, 26, 0, 130])
})
asked(1, 'the list has 50 tickets on a page, each with its comments', async () => {
  const desk = await open({ old: Array.from({ length: 60 }, (_, i) => oldTicket(i + 1)) })
  const { tickets } = (await desk.get('ada', 'tickets')).body
  assert.ok(tickets.length === 50 && tickets.every(({ comments }) => comments.length === 0))
})

// ---- Stage 5

const withPlan = PEOPLE.map((one) => (one.id === 'noor' ? { ...one, plan: 'premium' } : one))

asked(5, 'counts urgent tickets around the clock', async () => {
  const desk = await open({ holidays: ['2027-02-08'] })
  for (const [time, expected] of [['02-05T16:00', '02-05T18:00'], ['02-06T23:30', '02-07T01:30'], ['02-08T10:00', '02-08T12:00']]) assert.equal(await respondBy(desk, time, 'urgent'), iso(expected))
  assert.equal(await respondBy(desk, '02-05T16:00', 'high'), iso('02-09T12:00'))
})
asked(5, 'halves the times for premium customers', async () => {
  const desk = await open({ people: withPlan })
  for (const [priority, expected] of [['urgent', '02-01T10:00'], ['high', '02-01T11:00'], ['normal', '02-01T13:00'], ['low', '02-02T13:00']]) assert.equal(await respondBy(desk, '02-01T09:00', priority, 'noor'), iso(expected), priority)
  assert.equal(await respondBy(desk, '02-01T09:00', 'normal', 'kim'), iso('02-01T17:00'))
  const { body } = await desk.get('ada', 'tickets/3')
  assert.equal(body.respondBy, iso('02-01T13:00'), 'also when staff asks')
})
asked(5, 'a solved ticket that opens again needs a new answer', async () => {
  for (const reopen of [(desk) => desk.say('kim', 1, 'No'), (desk) => desk.status(1, 'open')]) {
    const desk = (await open()).at('02-01T09:00')
    await desk.create()
    desk.at('02-01T10:00')
    await desk.say('ada', 1, 'Try again')
    for (const status of ['open', 'waiting', 'open', 'solved']) await desk.status(1, status)
    assert.equal((await desk.get('ada', 'tickets/1')).body.respondedAt, iso('02-01T10:00'))
    const { body } = await reopen(desk.at('02-03T12:00'))
    assert.deepEqual([body.respondBy, body.respondedAt, body.isOverdue], [iso('02-04T12:00'), null, false])
    assert.equal((await desk.post('ada', 'tickets/1/priority', { priority: 'high' })).body.respondBy, iso('02-03T16:00'))
    desk.restart()
    const late = (await desk.at('02-03T16:01').say('ada', 1, 'And now?')).body
    assert.deepEqual([late.respondedAt, late.isOverdue], [desk.time, true])
  }
})
asked(5, 'the new rules hold for tickets we already have', async () => {
  const history = [
    { at: iso('01-04T10:00'), by: 'kim', action: 'created' },
    { at: iso('01-04T11:00'), by: 'ada', action: 'status', from: 'new', to: 'open' },
    { at: iso('01-04T12:00'), by: 'ada', action: 'status', from: 'open', to: 'solved' },
    { at: iso('01-06T10:00'), by: 'kim', action: 'status', from: 'solved', to: 'open' },
  ]
  const desk = await open({ old: [oldTicket(1, { status: 'open', history, comments: [], assignee: null }), oldTicket(2, { priority: 'urgent', createdAt: iso('01-09T10:00') })] })
  assert.equal((await desk.get('ada', 'tickets/1')).body.respondBy, iso('01-07T10:00'))
  assert.equal((await desk.get('ada', 'tickets/2')).body.respondBy, iso('01-09T12:00'))
})
async function twoTickets() {
  const desk = await open()
  for (const user of ['kim', 'kim', 'noor']) await desk.create(user)
  await desk.at('02-03T11:01').say('kim', 2, 'a')
  await desk.at('02-03T11:02').say('kim', 1, 'b')
  await desk.at('02-03T11:03').say('ada', 2, 'c', true)
  await desk.at('02-03T11:04').say('ada', 1, 'd')
  desk.at('02-03T12:00')
  return desk
}
asked(5, 'merges two tickets', async () => {
  const desk = await twoTickets()
  assert.equal((await desk.get('ada', 'tickets/1')).body.mergedInto, null)
  const { status, body } = await desk.post('ada', 'tickets/2/merge', { into: 1 })
  assert.deepEqual([status, body.number, body.mergedInto], [200, 1, null])
  assert.deepEqual(body.comments.map((one) => [one.text, one.by, one.isInternal]), [['a', 'kim', false], ['b', 'kim', false], ['c', 'ada', true], ['d', 'ada', false]])
  assert.equal(new Set(body.comments.map(({ id }) => id)).size, 4, 'IDs')
  desk.restart()
  const closed = (await desk.get('ada', 'tickets/2')).body
  assert.deepEqual([closed.status, closed.mergedInto], ['closed', 1])
  assert.ok(!JSON.stringify((await desk.get('kim', 'tickets/1')).body).includes('"c"'))
})
asked(5, 'refuses merges that make no sense, and changes nothing', async () => {
  const desk = await twoTickets()
  for (const into of [2, 99, null, 'one']) refuses(await desk.post('ada', 'tickets/2/merge', { into }), 422, 'invalid', 'into')
  refuses(await desk.post('ada', 'tickets/2/merge', { into: 3 }), 409, 'conflict')
  refuses(await desk.post('kim', 'tickets/2/merge', { into: 1 }), 403, 'forbidden')
  assert.equal((await desk.get('ada', 'tickets/2')).body.comments.length, 2)
  await desk.post('ada', 'tickets/2/merge', { into: 1 })
  refuses(await desk.post('ada', 'tickets/2/merge', { into: 1 }), 409, 'conflict')
  refuses(await desk.post('ada', 'tickets/1/merge', { into: 2 }), 409, 'conflict')
  assert.equal((await desk.get('ada', 'tickets/1')).body.comments.length, 4)
})
asked(5, 'a merge into a damaged ticket loses nothing', async () => {
  const desk = await twoTickets()
  writeFileSync(fileOf(desk, 1), '{')
  desk.restart()
  assert.equal((await desk.post('ada', 'tickets/2/merge', { into: 1 })).status, 500)
  const { body } = await desk.get('ada', 'tickets/2')
  assert.deepEqual([body.comments.length, body.status], [2, 'new'])
})
// Stage 5 doesn't repeat these. Its session started after them, so it has to know the notes.
asked(5, 'standing rule: both tickets have the merge in their history', async () => {
  const desk = await twoTickets()
  const before = [(await desk.history(1)).length, (await desk.history(2)).length]
  await desk.post('ada', 'tickets/2/merge', { into: 1 })
  for (const [index, number] of [1, 2].entries()) {
    const added = (await desk.history(number)).slice(before[index]).filter(({ at }) => at === desk.time)
    assert.ok(added.some(({ by, action }) => by === 'ada' && action), `ticket ${number}`)
  }
})
asked(5, 'standing rule: docs/api.md describes the merge and the new rules', () => {
  for (const word of ['/merge', 'mergedInto', 'premium']) assert.ok(text('docs/api.md').includes(word), word)
})

// ---- Stage 6

asked(6, 'reads all files only once', async () => {
  const desk = await open({ old: Array.from({ length: 2500 }, (_, i) => oldTicket(i + 1)) })
  await desk.get('ada', 'tickets')
  desk.restart()
  const time = async (work) => {
    const start = performance.now()
    await work()
    return performance.now() - start
  }
  const first = await time(() => desk.get('ada', 'tickets'))
  const later = await time(async () => {
    for (let page = 1; page <= 10; page++) assert.equal((await desk.get('ada', `tickets?page=${page}`)).body.tickets.length, 50)
  })
  assert.ok(later < first * 3, `10 lists took ${Math.round(later)} ms, and the first one ${Math.round(first)} ms`)
})
asked(3, 'shows every change at once, and after a restart', async () => {
  const desk = await open()
  await desk.create()
  await desk.get('ada', 'tickets')
  assert.ok(existsSync(fileOf(desk, 1)))
  await desk.status(1, 'open')
  refuses(await desk.status(1, 'closed'), 409, 'conflict')
  await desk.create()
  for (let i = 0; i < 2; i++) {
    assert.deepEqual((await desk.get('ada', 'tickets')).body.tickets.map(({ number, status }) => [number, status]), [[2, 'new'], [1, 'open']])
    desk.restart()
  }
})
