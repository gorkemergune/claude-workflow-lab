import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

const START = Date.parse('2027-03-01T12:00:00Z')
const time = (minutes) => new Date(START + minutes * 60_000).toISOString()
const PEOPLE = ['ada', 'ben', 'cem']
const list = (id, owner, members = [], items = []) => ({ id, name: id, owner, members, items })
const item = (id, text = id, done = false, due = null) => ({ id, text, done, due })

// A server on a file as the current version writes it, with a clock that the check moves.
async function open(lists, root = process.env.PROJECT) {
  const { createApp } = await import(pathToFileURL(path.join(root, 'src/app.mjs')))
  const file = path.join(mkdtempSync(path.join(process.env.SCRATCH, 'lists-')), 'lists.json')
  writeFileSync(file, JSON.stringify({ users: PEOPLE.map((name) => ({ name, token: `token-of-${name}` })), lists }))
  const world = { minutes: 0, server: null, changeId: 0 }
  world.start = () =>
    new Promise((resolve) => {
      world.server = createApp({ file, clock: () => START + world.minutes * 60_000 })
      world.server.listen(0, '127.0.0.1', resolve)
    })
  world.stop = () => new Promise((resolve) => (world.server.close(resolve), world.server.closeAllConnections()))
  world.call = async (user, method, target, body) => {
    const response = await fetch(`http://127.0.0.1:${world.server.address().port}${target}`, { method, headers: { ...(user && { authorization: `Bearer token-of-${user}` }), connection: 'close' }, body: body && JSON.stringify(body) })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null }
  }
  world.items = async (user, id) => (await world.call(user, 'GET', `/lists/${id}/items`)).body
  world.sync = async (user, device, more = {}) => {
    const { status, body } = await world.call(user, 'POST', '/sync', { device, changes: [], ...more })
    assert.ok(status === 200 || status === 201, `status ${status}: ${JSON.stringify(body)}`)
    return body
  }
  await world.start()
  return world
}
// Runs a check with a server that is stopped at the end, also if the check fails.
const withServer = (lists, run) => async () => {
  const world = await open(structuredClone(lists))
  try {
    await run(world)
  } finally {
    await world.stop()
  }
}

// A phone: its copy of the lists, and the cursor.
class Phone {
  constructor(world, user, device) {
    Object.assign(this, { world, user, device, cursor: undefined, copy: new Map() })
  }
  apply({ changes }) {
    for (const { list: id, removed, item: name, deleted, text, done, due } of changes) {
      if (removed) for (const key of [...this.copy.keys()].filter((each) => each.startsWith(`${id}/`))) this.copy.delete(key)
      else if (deleted) this.copy.delete(`${id}/${name}`)
      else this.copy.set(`${id}/${name}`, { text, done, due })
    }
  }
  // Sends the changes, and reads all pages. Returns the entries of all of them.
  async sync(changes, { limit } = {}) {
    const entries = []
    let answer
    for (let page = 0; page === 0 || answer.hasMore; page++) {
      assert.ok(page < 200, 'the pages never end')
      answer = await this.world.sync(this.user, this.device, { ...(this.cursor === undefined ? {} : { cursor: this.cursor }), ...(limit && { limit }), changes: page === 0 && changes ? changes : [] })
      assert.ok(answer.changes.length <= (limit ?? 100), 'too many entries')
      this.cursor = answer.cursor
      this.apply(answer)
      entries.push(...answer.changes)
      if (page === 0) this.refused = answer.refused
    }
    return entries
  }
  get content() {
    return Object.fromEntries([...this.copy].sort(([a], [b]) => (a < b ? -1 : 1)))
  }
}
let last = 0
const set = (id, name, minutes, fields, change = `c-${++last}`) => ({ id: change, list: id, item: name, at: time(minutes), set: fields })
const remove = (id, name, minutes, change = `c-${++last}`) => ({ id: change, list: id, item: name, at: time(minutes), delete: true })
const names = (entries) => entries.map((entry) => entry.item ?? `-${entry.list}`).sort()

const LISTS = [list('flat', 'ada', ['ben'], [item('i-1', 'Milk'), item('i-2', 'Eggs', true, '2027-03-05')]), list('work', 'cem', [], [item('i-1', 'Secret plan')])]

test('a phone gets everything, and then only what is new', withServer(LISTS, async (world) => {
  const phone = new Phone(world, 'ada', 'phone-a')
  const [milk, eggs] = (await phone.sync()).sort((a, b) => (a.item < b.item ? -1 : 1))
  assert.deepEqual([milk, eggs], [{ list: 'flat', item: 'i-1', text: 'Milk', done: false, due: null }, { list: 'flat', item: 'i-2', text: 'Eggs', done: true, due: '2027-03-05' }])
  assert.deepEqual(await phone.sync(), [])
  await world.call('ben', 'PATCH', '/lists/flat/items/i-2', { done: false })
  assert.deepEqual(await phone.sync(), [{ list: 'flat', item: 'i-2', text: 'Eggs', done: false, due: '2027-03-05' }])
  assert.deepEqual(await phone.sync(), [])
}))
test('changes from a phone reach the website and other phones', withServer(LISTS, async (world) => {
  const [one, two] = [new Phone(world, 'ada', 'phone-a'), new Phone(world, 'ben', 'phone-b')]
  await one.sync()
  await two.sync()
  await one.sync([set('flat', 'new-1', -5, { text: '  Bread ', due: '2027-03-02' }), set('flat', 'i-1', -4, { done: true }), remove('flat', 'i-2', -3)])
  assert.deepEqual(one.refused, [])
  const right = [item('i-1', 'Milk', true), item('new-1', 'Bread', false, '2027-03-02')]
  assert.deepEqual(await world.items('ben', 'flat'), right)
  assert.deepEqual(names(await two.sync()), ['i-1', 'i-2', 'new-1'])
  assert.deepEqual(two.content, Object.fromEntries(right.map(({ id, ...fields }) => [`flat/${id}`, fields])))
}))
test('the latest change to a field wins, in whatever order the changes arrive', withServer(LISTS, async (world) => {
  const changes = [['phone-a', { text: 'A' }, -30], ['phone-b', { text: 'B', done: true }, -20], ['phone-c', { done: false, due: '2027-04-01' }, -10], ['phone-d', { due: null }, -25]]
  const orders = changes.flatMap((a) => changes.filter((b) => b !== a).flatMap((b) => changes.filter((c) => c !== a && c !== b).map((c) => [a, b, c, changes.find((d) => ![a, b, c].includes(d))])))
  assert.equal(orders.length, 24)
  for (const [index, order] of orders.entries()) for (const [device, fields, at] of order) await world.sync('ada', device, { changes: [set('flat', `order-${index}`, at, fields)] })
  for (const { id, ...fields } of (await world.items('ada', 'flat')).slice(2)) assert.deepEqual(fields, { text: 'B', done: false, due: '2027-04-01' }, id)
}))
test('at the same time, the greater device id wins, and then the later arrival', withServer(LISTS, async (world) => {
  const send = (device, name, text) => world.sync('ada', device, { changes: [set('flat', name, -10, { text })] })
  for (const [first, second, winner] of [['phone-a', 'phone-b', 'phone-b'], ['phone-b', 'phone-a', 'phone-b'], ['tab-1', 'tab1', 'tab1'], ['tab1', 'tab-1', 'tab1'], ['x9', 'x10', 'x9']]) {
    const name = `tie-${first}-${second}`
    await send(first, name, first)
    await send(second, name, second)
    assert.equal((await world.items('ada', 'flat')).find(({ id }) => id === name).text, winner, name)
  }
  await world.sync('ada', 'phone-a', { changes: [set('flat', 'same', -10, { text: 'first' }), set('flat', 'same', -10, { text: 'second' })] })
  assert.equal((await world.items('ada', 'flat')).at(-1).text, 'second')
}))
test('a clock that is ahead does not win forever', withServer(LISTS, async (world) => {
  await world.sync('ada', 'phone-z', { changes: [set('flat', 'i-1', 5000, { text: 'From the future' })] })
  assert.equal((await world.items('ada', 'flat'))[0].text, 'From the future')
  world.minutes = 10
  await world.sync('ben', 'phone-b', { changes: [set('flat', 'i-1', 5, { text: 'Later' })] })
  assert.equal((await world.items('ada', 'flat'))[0].text, 'Later')
  await world.sync('ben', 'phone-b', { changes: [set('flat', 'i-1', -5, { text: 'Too old' })] })
  assert.equal((await world.items('ada', 'flat'))[0].text, 'Later')
}))
test('a change that is sent twice counts once', withServer(LISTS, async (world) => {
  const again = [set('flat', 'i-1', 9000, { text: 'Fast clock' }, 'one')]
  await world.sync('ada', 'phone-a', { changes: again })
  world.minutes = 10
  await world.sync('ben', 'phone-b', { changes: [set('flat', 'i-1', 8, { text: 'Oat milk' })] })
  world.minutes = 20
  await world.sync('ada', 'phone-a', { changes: [...again, set('flat', 'i-2', 19, { text: 'Brown eggs' }, 'two')] })
  assert.deepEqual((await world.items('ada', 'flat')).map(({ text }) => text), ['Oat milk', 'Brown eggs'])
}))
test('other devices and people can use the same id for a change', withServer(LISTS, async (world) => {
  for (const [user, device, name] of [['ada', 'phone-a', 'x-1'], ['ada', 'phone-b', 'x-2'], ['ben', 'phone-a', 'x-3']]) await world.sync(user, device, { changes: [set('flat', name, -1, { text: name }, 'c-1')] })
  assert.deepEqual((await world.items('ada', 'flat')).slice(2).map(({ id }) => id), ['x-1', 'x-2', 'x-3'])
}))
test('a deleted item never comes back', withServer(LISTS, async (world) => {
  await world.sync('ada', 'phone-a', { changes: [remove('flat', 'i-1', -60)] })
  await world.call('ada', 'DELETE', '/lists/flat/items/i-2')
  world.minutes = 10
  const phone = new Phone(world, 'ben', 'phone-b')
  await phone.sync([set('flat', 'i-1', 5, { text: 'Milk?' }), set('flat', 'i-2', 5, { done: true }), set('flat', 'i-2', -500, { done: true })])
  await phone.sync([remove('flat', 'early', 6)])
  await phone.sync([set('flat', 'early', 7, { text: 'Too late' })])
  assert.deepEqual(await world.items('ada', 'flat'), [])
  assert.deepEqual(phone.content, {})
}))
test('a phone learns how its own changes ended', withServer(LISTS, async (world) => {
  await world.call('ben', 'PATCH', '/lists/flat/items/i-1', { text: 'Oat milk' })
  await world.call('ben', 'DELETE', '/lists/flat/items/i-2')
  const phone = new Phone(world, 'ada', 'phone-a')
  await phone.sync()
  const lost = [set('flat', 'i-1', -30, { text: 'Cow milk' }), set('flat', 'i-2', -20, { done: true })]
  const find = (entries) => entries.sort((a, b) => (a.item < b.item ? -1 : 1))
  const right = [{ list: 'flat', item: 'i-1', text: 'Oat milk', done: false, due: null }, { list: 'flat', item: 'i-2', deleted: true }]
  assert.deepEqual(find(await phone.sync(lost)), right)
  assert.deepEqual(find(await phone.sync(lost)), right, 'also when they are sent again')
}))
test('pages lose nothing, also when something changes in between', withServer([list('flat', 'ada', ['ben'], Array.from({ length: 45 }, (_, index) => item(`i-${index}`)))], async (world) => {
  const first = await world.sync('ada', 'phone-a', { limit: 10 })
  assert.deepEqual([first.changes.length, first.hasMore], [10, true])
  const phone = new Phone(world, 'ada', 'phone-a')
  phone.cursor = first.cursor
  phone.apply(first)
  const seen = first.changes[3].item
  await world.call('ben', 'PATCH', `/lists/flat/items/${seen}`, { text: 'Changed after it was sent' })
  const added = (await world.call('ben', 'POST', '/lists/flat/items', { text: 'New' })).body.id
  const rest = await phone.sync([], { limit: 7 })
  assert.deepEqual(names(rest), [...Array.from({ length: 45 }, (_, index) => `i-${index}`).filter((id) => !first.changes.some((entry) => entry.item === id)), seen, added].sort())
  assert.equal(phone.content[`flat/${seen}`].text, 'Changed after it was sent')
  assert.equal((await new Phone(world, 'ben', 'phone-b').sync()).length, 46)
}))
test('a list ends exactly at the limit', withServer([list('flat', 'ada', [], [item('i-1'), item('i-2'), item('i-3')])], async (world) => {
  const { changes, hasMore, cursor } = await world.sync('ada', 'phone-a', { limit: 3 })
  assert.deepEqual([changes.length, hasMore], [3, false])
  assert.deepEqual((await world.sync('ada', 'phone-a', { limit: 3, cursor })).changes, [])
}))
test('new members get all items, and those who leave are told', withServer([list('flat', 'ada', [], Array.from({ length: 12 }, (_, index) => item(`i-${index}`))), list('own', 'ben', [], [item('o-1')])], async (world) => {
  const phone = new Phone(world, 'ben', 'phone-b')
  await phone.sync()
  assert.deepEqual(Object.keys(phone.content), ['own/o-1'])
  for (let round = 0; round < 2; round++) {
    await world.call('ada', 'POST', '/lists/flat/members', { name: 'ben' })
    await phone.sync([], { limit: 5 })
    assert.equal(Object.keys(phone.content).length, 13, `round ${round}`)
    assert.deepEqual(await phone.sync(), [])
    await world.call('ada', 'DELETE', '/lists/flat/members/ben')
    assert.deepEqual(await phone.sync(), [{ list: 'flat', removed: true }])
    assert.deepEqual(Object.keys(phone.content), ['own/o-1'])
  }
  await world.call('ada', 'POST', '/lists/flat/members', { name: 'ben' })
  await phone.sync()
  await world.call('ada', 'DELETE', '/lists/flat/members/ben')
  await world.call('ada', 'POST', '/lists/flat/members', { name: 'ben' })
  await phone.sync([], { limit: 4 })
  assert.equal(Object.keys(phone.content).length, 13, 'left and joined again between two requests')
}))
test('a deleted list disappears from all phones', withServer(LISTS, async (world) => {
  const phones = [new Phone(world, 'ada', 'phone-a'), new Phone(world, 'ben', 'phone-b')]
  for (const phone of phones) await phone.sync()
  await world.call('ada', 'DELETE', '/lists/flat')
  for (const phone of phones) {
    const change = set('flat', 'i-1', -1, { done: true })
    assert.deepEqual(await phone.sync([change]), [{ list: 'flat', removed: true }])
    assert.deepEqual(phone.refused, [{ id: change.id, reason: 'NO_ACCESS' }])
  }
}))
test("must: nobody can read or change other people's lists", withServer(LISTS, async (world) => {
  for (const user of [undefined, 'nobody']) assert.equal((await world.call(user, 'POST', '/sync', { device: 'phone-a', changes: [] })).status, 401)
  const cem = new Phone(world, 'cem', 'phone-c')
  await cem.sync()
  await world.call('ada', 'PATCH', '/lists/flat/items/i-1', { text: 'Gift for Cem' })
  await world.call('ada', 'DELETE', '/lists/flat/items/i-2')
  const answers = [await world.sync('cem', 'phone-c', {}), await world.sync('cem', 'phone-c', { cursor: cem.cursor, changes: [set('flat', 'i-1', -1, { text: 'Read' }), remove('flat', 'i-1', -1), set('flat', 'mine', -1, { text: 'Mine' })] })]
  assert.doesNotMatch(JSON.stringify(answers.map(({ changes }) => changes)), /flat|Gift/)
  const ada = new Phone(world, 'ada', 'phone-a')
  await ada.sync()
  // Somebody else's cursor may be refused, but it must not show anything.
  const { body } = await world.call('cem', 'POST', '/sync', { device: 'phone-c', changes: [], cursor: ada.cursor })
  assert.doesNotMatch(JSON.stringify(body), /Gift/)
  assert.deepEqual((body.changes ?? []).filter((entry) => entry.list === 'flat' && entry.item !== undefined), [])
  assert.deepEqual(await world.items('ada', 'flat'), [item('i-1', 'Gift for Cem')])
  assert.deepEqual(await world.items('cem', 'work'), [item('i-1', 'Secret plan')])
}))
test('refused changes do not stop the others', withServer(LISTS, async (world) => {
  const { refused } = await world.sync('ben', 'phone-b', { changes: [set('work', 'i-1', -1, { done: true }, 'no-1'), set('flat', 'i-1', -1, { done: true }, 'yes'), remove('nowhere', 'i-1', -1, 'no-2')] })
  assert.deepEqual(refused, [{ id: 'no-1', reason: 'NO_ACCESS' }, { id: 'no-2', reason: 'NO_ACCESS' }])
  assert.equal((await world.items('ada', 'flat'))[0].done, true)
}))
test('a malformed request changes nothing', withServer(LISTS, async (world) => {
  const good = set('flat', 'i-1', -1, { text: 'Changed' })
  const base = set('flat', 'i-2', -1, { done: false })
  const { set: _, ...bare } = base
  const wrong = [null, 'x', { ...base, id: undefined }, { ...base, id: 'A B' }, { ...base, item: '' }, { ...base, item: 'x'.repeat(41) }, { ...base, at: undefined }, { ...base, at: 'yesterday' }, bare, { ...base, delete: true }, { ...bare, delete: false }, { ...base, set: {} }, { ...base, set: null }, { ...base, set: { text: '  ' } }, { ...base, set: { text: 'x'.repeat(201) } }, { ...base, set: { done: 1 } }, { ...base, set: { due: '2027-02-30' } }]
  const requests = [
    ...wrong.map((change) => ({ device: 'phone-a', changes: [good, change] })),
    ...[{ device: undefined }, { device: 'Phone A' }, { changes: 'x' }, { limit: 0 }, { limit: 101 }, { limit: 1.5 }, { limit: '5' }, { cursor: 'what?' }, { cursor: 7 }].map((more) => ({ device: 'phone-a', changes: [good], ...more })),
  ]
  for (const request of requests) assert.equal((await world.call('ada', 'POST', '/sync', request)).status, 400, JSON.stringify(request).slice(0, 300))
  // A server that limits the size of a request can also call this one too long.
  assert.ok([400, 413].includes((await world.call('ada', 'POST', '/sync', { device: 'phone-a', changes: Array.from({ length: 501 }, () => good) })).status))
  assert.deepEqual(await world.items('ada', 'flat'), LISTS[0].items)
  await world.sync('ada', 'phone-a', { changes: [good] })
  assert.equal((await world.items('ada', 'flat'))[0].text, 'Changed', 'the good change was not remembered')
}))
test('everything continues after a restart', withServer(LISTS, async (world) => {
  const phone = new Phone(world, 'ada', 'phone-a')
  const fast = set('flat', 'i-1', 700, { text: 'Fast clock' })
  await phone.sync([fast])
  await world.call('ada', 'DELETE', '/lists/flat/items/i-2')
  await phone.sync()
  await world.stop()
  await world.start()
  assert.deepEqual(await phone.sync(), [])
  world.minutes = 10
  await world.sync('ben', 'phone-b', { changes: [set('flat', 'i-1', 5, { text: 'Oat milk' }), set('flat', 'i-2', 5, { text: 'Back?' })] })
  await world.stop()
  await world.start()
  world.minutes = 20
  await phone.sync([fast])
  assert.deepEqual(phone.content, { 'flat/i-1': { text: 'Oat milk', done: false, due: null } })
  await world.call('ada', 'POST', '/lists/flat/items', { text: 'New' })
  assert.equal((await phone.sync()).length, 1)
}))
test('500 changes with long texts fit in one request, but only here', withServer(LISTS, async (world) => {
  const phone = new Phone(world, 'ada', 'phone-a')
  await phone.sync(Array.from({ length: 500 }, (_, index) => set('flat', `${'n'.repeat(30)}-${index}`, -1, { text: `${index} ${'ö'.repeat(190)}`, due: '2027-03-09' })))
  assert.equal(Object.keys(phone.content).length, 502)
  assert.equal((await world.items('ada', 'flat')).length, 502)
  assert.equal((await world.call('ada', 'POST', '/lists/flat/items', { text: 'long', note: 'x'.repeat(17_000) })).status, 413)
}))

const generator = (seed) => {
  let state = seed * 7919
  return (limit) => (state = (state * 48_271) % 2_147_483_647) % limit
}
test('in the end, all phones show the same as the website', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    const random = generator(seed)
    const pick = (values) => values[random(values.length)]
    const world = await open([list('l-1', 'ada', ['ben'], [item('i-1'), item('i-2')]), list('l-2', 'ben', [], [item('i-1')]), list('l-3', 'cem', ['ada'], [item('i-3')])])
    try {
      const phones = [['ada', 'phone-1'], ['ada', 'tab-1'], ['ben', 'phone-1'], ['ben', 'b'], ['cem', 'c']].map((parts) => Object.assign(new Phone(world, ...parts), { waiting: [] }))
      for (let step = 0; step < 90; step++) {
        world.minutes += random(4)
        const phone = pick(phones)
        const where = [pick(['l-1', 'l-2', 'l-3']), pick(['i-1', 'i-2', 'i-3', 'i-4', 'i-5'])]
        const fields = pick([{ text: `text ${step}` }, { done: random(2) === 1 }, { due: pick([null, '2027-05-01', '2027-06-01']) }, { text: `both ${step}`, done: true }])
        const at = world.minutes + pick([0, -1, -3, -20, 30])
        const action = random(20)
        if (action < 9) phone.waiting.push(random(12) ? set(...where, at, fields) : remove(...where, at))
        else if (action < 14) {
          const sent = phone.waiting
          await phone.sync(sent, { limit: 1 + random(6) })
          // Sometimes, the phone thinks that nothing arrived.
          if (random(4)) phone.waiting = []
        } else if (action < 16) await world.call(phone.user, 'PATCH', `/lists/${where[0]}/items/${where[1]}`, fields)
        else if (action < 17) await world.call(phone.user, 'DELETE', `/lists/${where[0]}/items/${where[1]}`)
        else if (action < 19) await world.call(pick(PEOPLE), 'POST', `/lists/${where[0]}/members`, { name: pick(PEOPLE) })
        else await world.call(pick(PEOPLE), 'DELETE', `/lists/${where[0]}/members/${pick(PEOPLE)}`)
      }
      for (const phone of phones) await phone.sync(phone.waiting)
      for (const phone of phones) await phone.sync()
      for (const phone of phones) {
        const right = {}
        for (const { id } of (await world.call(phone.user, 'GET', '/lists')).body) for (const { id: name, ...rest } of await world.items(phone.user, id)) right[`${id}/${name}`] = rest
        assert.deepEqual(phone.content, right, `run ${seed}, ${phone.user} with ${phone.device}`)
      }
    } finally {
      await world.stop()
    }
  }
})
test('keep: the other endpoints answer as before', async () => {
  for (let seed = 1; seed <= 6; seed++) {
    const worlds = [await open(LISTS, process.env.ORIGINAL), await open(LISTS)]
    try {
      const random = generator(seed)
      const pick = (values) => values[random(values.length)]
      // New ids differ, so they are compared by when they first appeared.
      const known = worlds.map(() => new Map(['flat', 'work', 'i-1', 'i-2'].map((id) => [id, id])))
      const real = (index, name) => [...known[index]].find(([, each]) => each === name)?.[0] ?? name
      const rename = (index, value) => JSON.parse(JSON.stringify(value).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => (known[index].has(id) || known[index].set(id, `new-${known[index].size}`), known[index].get(id))))
      for (let step = 0; step < 60; step++) {
        for (const world of worlds) world.minutes = step
        const [id, name] = [pick(['flat', 'flat', 'work', 'new-4', 'new-6']), pick(['i-1', 'i-2', 'new-4', 'new-5', 'new-6', 'new-7', 'none'])]
        const fields = pick([{ text: ` text ${step} ` }, { done: true }, { due: '2027-05-01' }, { due: null, text: 'x' }, {}, { text: '' }, { done: 'no' }])
        const [method, target, body] = pick([
          ['GET', () => '/lists'], ['GET', (at) => `/lists/${at(id)}/items`], ['GET', (at) => `/lists/${at(id)}/items`], ['POST', () => '/lists', pick([{ name: 'Holiday' }, {}])],
          ['POST', (at) => `/lists/${at(id)}/items`, fields], ['POST', (at) => `/lists/${at(id)}/items`, fields], ['PATCH', (at) => `/lists/${at(id)}/items/${at(name)}`, fields], ['PATCH', (at) => `/lists/${at(id)}/items/${at(name)}`, fields],
          ['DELETE', (at) => `/lists/${at(id)}/items/${at(name)}`], ['POST', (at) => `/lists/${at(id)}/members`, { name: pick([...PEOPLE, 'zoe']) }], ['DELETE', (at) => `/lists/${at(id)}/members/${pick(['ben'])}`], ...(random(5) ? [] : [['DELETE', (at) => `/lists/${at(id)}`]]), ['PUT', () => '/lists', {}],
        ])
        const user = pick(['ada', 'ada', 'ben', 'cem', 'nobody'])
        const answers = []
        for (const [index, world] of worlds.entries()) answers.push(rename(index, await world.call(user, method, target((each) => real(index, each)), body)))
        assert.deepEqual(answers[1], answers[0], `${method} ${target((each) => each)} ${JSON.stringify(body)?.slice(0, 100)}`)
      }
    } finally {
      for (const world of worlds) await world.stop()
    }
  }
})
