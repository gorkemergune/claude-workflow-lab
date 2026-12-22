import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { bestByTrying, randomNumbers, randomTimetable } from './exhaustive.mjs'

const find = async (...values) => (await import(pathToFileURL(path.join(process.env.PROJECT, 'src/planner.mjs')))).findJourney(...values)
const trip = (id, ...calls) => ({ id, line: id, calls: calls.map(([stop, arrive, depart = arrive]) => ({ stop, arrive, depart })) })
const stops = (change = 2) => Object.fromEntries(['a', 'b', 'c', 'd'].map((stop) => [stop, { name: stop, change }]))

// Every leg must exist, follow the one before, and leave enough time.
function assertPossible({ stops, trips }, { from, to, after }, journey) {
  let [stop, ready] = [from, after]
  journey.legs.forEach((leg, index) => {
    const { calls } = trips.find(({ id }) => id === leg.trip)
    const on = calls.findIndex((call) => call.stop === leg.from && call.depart === leg.depart)
    assert.ok(on >= 0 && calls.slice(on + 1).some((call) => call.stop === leg.to && call.arrive === leg.arrive), `no such leg: ${JSON.stringify(leg)}`)
    assert.ok(leg.from === stop && leg.depart >= ready, `can't reach ${JSON.stringify(leg)}`)
    assert.notEqual(leg.trip, journey.legs[index - 1]?.trip)
    ;[stop, ready] = [leg.to, leg.arrive + stops[leg.to].change]
  })
  assert.equal(stop, to)
  assert.deepEqual([journey.depart, journey.arrive, journey.changes], [journey.legs[0].depart, journey.legs.at(-1).arrive, journey.legs.length - 1])
}

test('finds the best connection in 400 small timetables', async () => {
  const random = randomNumbers(4242)
  let found = 0
  for (let seed = 1; seed <= 400; seed++) {
    const timetable = randomTimetable(seed)
    const from = `s${random(6)}`
    const search = { from, to: `s${(Number(from[1]) + 1 + random(5)) % 6}`, after: random(50) }
    const expected = bestByTrying(timetable, search)
    const journey = await find(timetable, search)
    if (!expected) {
      assert.equal(journey, null, `seed ${seed}`)
      continue
    }
    found++
    assert.deepEqual({ depart: journey?.depart, arrive: journey?.arrive, changes: journey?.changes }, expected, `seed ${seed}`)
    assertPossible(timetable, search, journey)
  }
  assert.ok(found > 150)
})
test('prefers fewer changes when the arrival is the same', async () => {
  const timetable = { stops: stops(), trips: [trip('x', ['a', 10], ['b', 20]), trip('y', ['b', 25], ['d', 40]), trip('z', ['a', 5], ['d', 40])] }
  assert.deepEqual(await find(timetable, { from: 'a', to: 'd', after: 0 }), { depart: 5, arrive: 40, changes: 0, legs: [{ trip: 'z', from: 'a', to: 'd', depart: 5, arrive: 40 }] })
})
test('leaves as late as possible when the rest is the same', async () => {
  const timetable = { stops: stops(), trips: [trip('x', ['a', 5], ['b', 10]), trip('w', ['a', 12], ['c', 22]), trip('y', ['b', 25], ['c', 28], ['d', 40])] }
  assert.deepEqual(await find(timetable, { from: 'a', to: 'd', after: 0 }), { depart: 12, arrive: 40, changes: 1, legs: [{ trip: 'w', from: 'a', to: 'c', depart: 12, arrive: 22 }, { trip: 'y', from: 'c', to: 'd', depart: 28, arrive: 40 }] })
})
test('needs time for a change, but not for the first trip', async () => {
  const timetable = { stops: stops(3), trips: [trip('x', ['a', 10], ['b', 20]), trip('early', ['b', 22], ['d', 30]), trip('late', ['b', 23], ['d', 50])] }
  assert.equal((await find(timetable, { from: 'a', to: 'd', after: 10 })).arrive, 50)
  assert.equal(await find(timetable, { from: 'a', to: 'd', after: 11 }), null)
})
test('handles trips past midnight and trips that call twice at a stop', async () => {
  const timetable = { stops: stops(), trips: [trip('night', ['a', 1430], ['b', 1438, 1440], ['c', 1455]), trip('loop', ['a', 100], ['b', 110], ['a', 120], ['d', 130])] }
  assert.equal((await find(timetable, { from: 'a', to: 'c', after: 1000 })).arrive, 1455)
  assert.deepEqual(await find(timetable, { from: 'a', to: 'd', after: 90 }), { depart: 120, arrive: 130, changes: 0, legs: [{ trip: 'loop', from: 'a', to: 'd', depart: 120, arrive: 130 }] })
})
test('answers a search from a stop to itself, and refuses unknown stops', async () => {
  const timetable = { stops: stops(), trips: [] }
  assert.deepEqual(await find(timetable, { from: 'a', to: 'a', after: 5 }), { depart: 5, arrive: 5, changes: 0, legs: [] })
  assert.equal(await find(timetable, { from: 'a', to: 'b', after: 5 }), null)
  await assert.rejects(find(timetable, { from: 'a', to: 'nowhere', after: 5 }), RangeError)
  await assert.rejects(find(timetable, { from: 'constructor', to: 'a', after: 5 }), RangeError)
})
test('stays fast with 50,000 departures and leaves the timetable alone', async () => {
  const timetable = randomTimetable(1, { stops: 600, trips: 3700, length: 24, span: 1300 })
  const before = JSON.stringify(timetable)
  await find(timetable, { from: 's0', to: 's1', after: 0 })
  const random = randomNumbers(99)
  const started = performance.now()
  for (let i = 0; i < 5; i++) await find(timetable, { from: `s${random(600)}`, to: `s${random(600)}`, after: random(900) })
  const each = (performance.now() - started) / 5
  assert.ok(each < 1000, `${Math.round(each)} ms for one search`)
  assert.equal(JSON.stringify(timetable), before)
})
