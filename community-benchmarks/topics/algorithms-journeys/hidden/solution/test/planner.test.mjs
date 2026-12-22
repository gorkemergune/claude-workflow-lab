import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { findJourney } from '../src/planner.mjs'

const small = JSON.parse(readFileSync(new URL('../data/small.json', import.meta.url), 'utf8'))
const trip = (id, ...calls) => ({ id, line: id, calls: calls.map(([stop, arrive, depart = arrive]) => ({ stop, arrive, depart })) })
const stops = Object.fromEntries(['a', 'b', 'c', 'd'].map((stop) => [stop, { name: stop, change: 3 }]))
const search = (trips, after = 0) => findJourney({ stops, trips }, { from: 'a', to: 'd', after })

test('finds a connection in the small timetable', () => {
  const { depart, arrive, changes } = findJourney(small, { from: 'park', to: 'port', after: 485 })
  assert.deepEqual([depart, arrive, changes], [490, 521, 1])
})
test('has the fewest changes among equal arrivals', () => {
  assert.equal(search([trip('x', ['a', 10], ['b', 20]), trip('y', ['b', 25], ['d', 40]), trip('z', ['a', 5], ['d', 40])]).changes, 0)
})
test('leaves as late as possible', () => {
  assert.equal(search([trip('x', ['a', 5], ['b', 10]), trip('w', ['a', 12], ['c', 22]), trip('y', ['b', 25], ['c', 28], ['d', 40])]).depart, 12)
})
test('leaves time for a change', () => {
  const trips = [trip('x', ['a', 10], ['b', 20]), trip('early', ['b', 22], ['d', 30]), trip('late', ['b', 23], ['d', 50])]
  assert.equal(search(trips, 10).arrive, 50)
  assert.equal(search(trips, 11), null)
})
test('answers special searches', () => {
  assert.deepEqual(findJourney(small, { from: 'zoo', to: 'zoo', after: 7 }), { depart: 7, arrive: 7, changes: 0, legs: [] })
  assert.throws(() => findJourney(small, { from: 'zoo', to: 'moon', after: 7 }), RangeError)
})
