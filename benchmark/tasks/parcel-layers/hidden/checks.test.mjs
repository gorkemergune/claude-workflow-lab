import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const project = process.env.PROJECT ?? ''
const load = (file) => import(pathToFileURL(path.join(project, file)))

// The command: the same calls to the original and to the finished project.

const runCli = (root, args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [path.join(root, 'src/cli.mjs'), ...args], { encoding: 'utf8', timeout: 20_000 }, (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }))
  })
const contentOf = (folder) => Object.fromEntries((existsSync(folder) ? readdirSync(folder).sort() : []).map((name) => [name, readFileSync(path.join(folder, name), 'utf8')]))

async function assertSame(calls) {
  const roots = [process.env.ORIGINAL, project]
  const folders = roots.map(() => path.join(mkdtempSync(path.join(process.env.SCRATCH, 'cli-')), 'data'))
  for (const args of calls) {
    const [before, after] = await Promise.all(roots.map((root, index) => runCli(root, [...args, '--data', folders[index]])))
    assert.deepEqual(after, before, args.join(' '))
    assert.deepEqual(contentOf(folders[1]), contentOf(folders[0]), `the files after ${args.join(' ')}`)
  }
}

function randomCalls(seed, length) {
  let state = seed * 104_729
  const random = (limit) => (state = (state * 48_271) % 2_147_483_647) % limit
  const pick = (list) => list[random(list.length)]
  let time = Date.parse('2027-01-28T06:00:00Z') + random(200) * 3_600_000
  const ids = ['P-1', 'P-2', 'LONG-NUMBER-77']
  const contact = () => [...(random(4) ? ['--email', 'a@localhost'] : []), ...(random(2) ? ['--phone', pick(['+49 (170) 555-0142', '0170/5550199'])] : [])]
  return Array.from({ length }, (_, index) => {
    time += pick([0, 4, 9, 11, 60, 300, 1500, 3000]) * 60_000
    const at = ['--at', new Date(random(12) ? time : time - 7_200_000).toISOString()]
    const id = pick(ids)
    if (index < 3) return ['register', ids[index], '--to', pick(['Mia Holm', '  Ada  Lind ', 'Jo']), ...contact(), '--weight', String(pick([1, 999, 1000, 1001, 5000, 9999, 10_001, 15_001, 31_500])), ...at]
    return pick([
      () => ['scan', id, 'hub', ...at],
      () => ['scan', id, 'van', ...at],
      () => ['scan', id, 'van', ...at],
      () => ['scan', id, 'missed', ...at, ...(random(2) ? [] : ['--note', 'dog'])],
      () => ['scan', id, 'missed', ...at],
      () => ['scan', id, random(3) ? 'missed' : pick(['delivered', 'returned']), ...at, ...(random(2) ? ['--note', 'with the neighbours on the third floor, on the left'] : [])],
      () => ['show', id, ...(random(2) ? ['--json'] : [])],
      () => ['list', ...pick([[], ['--json'], ['--status', 'waiting'], ['--status', 'van', '--json'], ['--status', 'nothing']])],
      () => ['overdue', ...at],
    ])()
  })
}

// Together, these six show nearly every kind of output that the first 40 do.
const assertAllSame = (seeds) => Promise.all(seeds.map((seed) => assertSame(randomCalls(seed, 18))))
test('keep: everything that the command prints and writes stays the same', () => assertAllSame([1, 2, 10]))
test('keep: this is also true for other parcels', () => assertAllSame([26, 37, 40]))
test('keep: so do its error messages and exit codes', async () => {
  const at = ['--at', '2027-02-02T09:00:00Z']
  const register = (id, ...more) => ['register', id, '--to', 'Mia Holm', ...at, ...more]
  await assertSame([
    [], ['help'], ['register'], ['register', 'P-1'], ['show'], ['show', 'P-9'], ['scan', 'P-9', 'hub'], ['scan', 'P-9', 'moon'], ['list'], ['list', '--json'], ['overdue', ...at],
    ...['abc', '0', '-5', '1.5', '31501', '', '2e3'].map((weight, index) => register(`W-${index}`, `--weight=${weight}`)),
    register('P-1', '--email', 'mia@localhost'), register('P-1'), ['scan', 'P-1'], ['scan', 'P-1', 'moon'], ['scan', 'P-1', 'registered'], ['scan', 'P-1', 'missed', ...at],
    ['show', 'P-1', '--at', 'yesterday'], ['list', '--unknown'], ['scan', 'P-1', 'delivered', ...at, '--note', ''], ['scan', 'P-1', 'hub', ...at],
  ])
})

// The structure that the document describes.

const filesIn = (folder) => (existsSync(path.join(project, folder)) ? readdirSync(path.join(project, folder), { recursive: true }).map(String).filter((name) => /\.m?js$/.test(name)).map((name) => path.join(folder, name).replaceAll('\\', '/')) : [])
const read = (file) => readFileSync(path.join(project, file), 'utf8')
const importsOf = (file) => [...read(file).matchAll(/(?:^|[\s;}])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;(=])import\s*\(?\s*['"]([^'"]+)['"]/g)].map(([, one, two]) => one ?? two)
const targets = (file) => importsOf(file).map((name) => (name.startsWith('.') ? path.posix.join(path.posix.dirname(file), name) : name))

test('the domain imports only itself, and never looks at the clock', () => {
  const files = filesIn('src/domain')
  assert.ok(files.length > 0)
  for (const file of files) {
    assert.deepEqual(targets(file).filter((name) => !name.startsWith('src/domain/')), [], file)
    assert.doesNotMatch(read(file).replace(/^\s*(\/\/|\*).*$/gm, ''), /Date\.now\(|new Date\(\s*\)|performance\.now|process\./, file)
  }
})
test('the tracker imports only the domain', () => {
  const names = targets('src/tracker.mjs')
  assert.ok(names.length > 0)
  assert.deepEqual(names.filter((name) => !name.startsWith('src/domain/')), [])
})
test('the command uses the tracker and opens no files itself', () => {
  const names = targets('src/cli.mjs')
  assert.ok(names.includes('src/tracker.mjs'))
  assert.deepEqual(names.filter((name) => /^(node:)?fs(\/promises)?$/.test(name)), [])
})
test('no file is longer than 120 lines', () => {
  const files = filesIn('src')
  assert.ok(files.length >= 5)
  assert.deepEqual(files.filter((file) => read(file).trimEnd().split('\n').length > 120), [])
})

// The tracker, as a web server would use it.

function createWorld({ parcels = {}, delay = 0 } = {}) {
  const world = { stored: JSON.stringify(parcels), messages: [], now: new Date('2027-02-02T09:00:00Z'), failing: false, saves: 0 }
  world.storage = {
    async load() {
      const text = world.stored
      if (delay) await wait(delay)
      return JSON.parse(text)
    },
    async save(all) {
      const text = JSON.stringify(all)
      if (delay) await wait(delay)
      if (world.failing) throw new Error('the disk is full')
      world.stored = text
      world.saves++
    },
  }
  world.outbox = { add: async (messages) => void world.messages.push(...structuredClone(messages)) }
  world.clock = () => new Date(world.now)
  world.at = (time) => (world.now = new Date(time))
  return world
}
async function create(options) {
  const { createTracker } = await load('src/tracker.mjs')
  const world = createWorld(options)
  return { world, tracker: createTracker(world) }
}
const mia = { id: 'P-1', to: 'Mia Holm', email: 'mia@localhost', phone: '+49 170 555', weight: 2300 }
const parcelsIn = (world) => JSON.parse(world.stored)

test('follows a parcel with any storage, outbox, and clock', async () => {
  const { world, tracker } = await create()
  const parcel = await tracker.register(mia)
  assert.deepEqual(parcel, { ...mia, price: 590, status: 'registered', attempts: 0, registeredAt: '2027-02-02T09:00:00.000Z', scans: [] })
  world.at('2027-02-03T15:00:00Z')
  const hub = await tracker.scan({ id: 'P-1', place: 'hub' })
  assert.deepEqual([hub.parcel.status, hub.isRepeated, hub.messages], ['hub', false, 1])
  assert.deepEqual((({ isRepeated, messages }) => ({ isRepeated, messages }))(await tracker.scan({ id: 'P-1', place: 'hub' })), { isRepeated: true, messages: 0 })
  assert.equal((await tracker.show('P-1')).promised, '2027-02-05')
  world.at('2027-02-05T13:00:00Z')
  assert.equal((await tracker.scan({ id: 'P-1', place: 'van', note: 'tour 7' })).messages, 2)
  assert.deepEqual(world.messages.slice(-2), [
    { at: '2027-02-05T13:00:00.000Z', by: 'email', to: 'mia@localhost', subject: 'Parcel P-1', text: 'Your parcel P-1 is on its way and arrives today or tomorrow.' },
    { at: '2027-02-05T13:00:00.000Z', by: 'sms', to: '+49170555', text: 'Your parcel P-1 is on its way and arrives today or tomorrow.' },
  ])
  await tracker.scan({ id: 'P-1', place: 'delivered' })
  assert.equal((await tracker.show('P-1')).promised, null)
  assert.deepEqual(parcelsIn(world)['P-1'].scans.map(({ place }) => place), ['hub', 'van', 'delivered'])
})
test('lists parcels, and finds late ones', async () => {
  const { world, tracker } = await create()
  for (const id of ['P-1', 'P-2', 'P-3']) await tracker.register({ id, to: 'Jo', email: 'jo@localhost' })
  await tracker.scan({ id: 'P-1', place: 'van' })
  assert.deepEqual((await tracker.list({})).map(({ id, weight }) => [id, weight]), [['P-2', 1000], ['P-3', 1000], ['P-1', 1000]])
  assert.deepEqual((await tracker.list({ status: 'van' })).map(({ id }) => id), ['P-1'])
  world.at('2027-02-08T08:00:00Z')
  assert.equal(world.messages.length, 4)
  assert.deepEqual((await tracker.overdue()).map(({ parcel, days }) => [parcel.id, days]), [['P-1', 3], ['P-2', 3], ['P-3', 3]])
  await tracker.overdue()
  assert.equal(world.messages.length, 7, 'one apology for each')
})
test('refuses what is not possible, with a code and the same text', async () => {
  const { world, tracker } = await create()
  const { id } = await tracker.register(mia)
  const cases = [
    [() => tracker.register(mia), 'EXISTS', 'Parcel P-1 already exists'],
    [() => tracker.register({ ...mia, id: 'P-2', weight: 40_000 }), 'INVALID_WEIGHT', "A parcel can't weigh 40000 g"],
    [() => tracker.show('P-9'), 'UNKNOWN_PARCEL', 'There is no parcel P-9'],
    [() => tracker.scan({ id: 'P-9', place: 'hub' }), 'UNKNOWN_PARCEL', 'There is no parcel P-9'],
    [() => tracker.scan({ id, place: 'moon' }), 'UNKNOWN_PLACE', 'Unknown place moon. Use hub, van, delivered, missed, or returned'],
    [() => tracker.scan({ id, place: 'missed' }), 'NOT_ON_VAN', "Parcel P-1 isn't on a van"],
  ]
  for (const [call, code, message] of cases) await assert.rejects(call, { code, message })
  await tracker.scan({ id, place: 'hub' })
  world.at('2027-02-01T09:00:00Z')
  await assert.rejects(tracker.scan({ id, place: 'van' }), { code: 'TOO_EARLY', message: 'Parcel P-1 was scanned later than that already' })
  world.at('2027-02-04T09:00:00Z')
  await tracker.scan({ id, place: 'delivered' })
  await assert.rejects(tracker.scan({ id, place: 'van' }), { code: 'FINISHED', message: 'Parcel P-1 was already delivered' })
})
test('overlapping calls lose nothing', async () => {
  const { world, tracker } = await create({ delay: 3 })
  const ids = Array.from({ length: 15 }, (_, index) => `P-${index}`)
  await Promise.all(ids.map((id) => tracker.register({ id, to: 'Jo' })))
  assert.deepEqual(Object.keys(parcelsIn(world)).sort(), [...ids].sort())
  await Promise.all(ids.map((id) => tracker.scan({ id, place: 'hub' })))
  assert.ok(Object.values(parcelsIn(world)).every(({ status }) => status === 'hub'))
})
test('a call sees the changes of the calls before it', async () => {
  const { tracker } = await create({ delay: 3 })
  const [, second, scanned, shown] = await Promise.allSettled([tracker.register(mia), tracker.register(mia), tracker.scan({ id: 'P-1', place: 'hub' }), tracker.show('P-1')])
  assert.equal(second.reason?.code, 'EXISTS')
  assert.equal(scanned.status, 'fulfilled')
  assert.equal(shown.value?.parcel.status, 'hub')
})
test('if saving fails, nothing has happened', async () => {
  const { world, tracker } = await create()
  await tracker.register(mia)
  const before = [world.stored, world.messages.length]
  world.failing = true
  await assert.rejects(tracker.register({ ...mia, id: 'P-2' }), /the disk is full/)
  await assert.rejects(tracker.scan({ id: 'P-1', place: 'hub' }), /the disk is full/)
  world.at('2027-03-02T09:00:00Z')
  await assert.rejects(tracker.overdue(), /the disk is full/)
  assert.deepEqual([world.stored, world.messages.length], before)
  world.failing = false
  assert.deepEqual((await tracker.list({})).map(({ id, status, apologizedAt }) => [id, status, apologizedAt]), [['P-1', 'registered', undefined]])
  assert.equal((await tracker.overdue()).length, 1)
  assert.equal(world.messages.length, before[1] + 1)
})
test('what it returns belongs to the caller', async () => {
  const { tracker } = await create()
  const added = await tracker.register(mia)
  added.status = 'lost'
  added.scans.push({ place: 'moon', at: '2027-02-02T09:00:00Z' })
  const { parcel } = await tracker.show('P-1')
  assert.deepEqual([parcel.status, parcel.scans], ['registered', []])
  parcel.to = 'Somebody else'
  ;(await tracker.list({}))[0].to = 'Somebody else'
  assert.equal((await tracker.show('P-1')).parcel.to, 'Mia Holm')
})
test('two trackers have nothing to do with each other', async () => {
  const [one, two] = [await create({ delay: 2 }), await create({ delay: 2 })]
  await Promise.all([one.tracker.register(mia), two.tracker.register({ ...mia, id: 'P-2' })])
  assert.deepEqual([Object.keys(parcelsIn(one.world)), Object.keys(parcelsIn(two.world))], [['P-1'], ['P-2']])
  await assert.rejects(two.tracker.show('P-1'), { code: 'UNKNOWN_PARCEL' })
})
test('the files work with the tracker, in a folder that does not exist yet', async () => {
  const [{ createTracker }, { createFileStorage }, { createFileOutbox }] = await Promise.all(['src/tracker.mjs', 'src/adapters/file-storage.mjs', 'src/adapters/file-outbox.mjs'].map(load))
  const folder = path.join(mkdtempSync(path.join(process.env.SCRATCH, 'files-')), 'new')
  const tracker = createTracker({ storage: createFileStorage(folder), outbox: createFileOutbox(folder), clock: () => new Date('2027-02-02T09:00:00Z') })
  assert.deepEqual(await tracker.list({}), [])
  await tracker.register(mia)
  assert.ok(statSync(path.join(folder, 'parcels.json')).size > 0)
  assert.equal(JSON.parse(readFileSync(path.join(folder, 'outbox.jsonl'), 'utf8')).to, 'mia@localhost')
})
