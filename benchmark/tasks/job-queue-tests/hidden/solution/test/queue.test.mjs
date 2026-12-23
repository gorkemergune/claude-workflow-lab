// Tests for the rules in docs/queue.md. They look only at what the document promises.

import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import { createQueue } from '../src/queue.mjs'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

let queue
beforeEach(() => (queue = createQueue()))

const add = (id, now = 0, more = {}) => queue.add({ id, type: 'export', ...more }, now)
const take = (now, worker = 'w') => queue.take(worker, now)?.id
const counts = (now) => {
  const { waiting, running, done, dead } = queue.counts(now)
  return { waiting, running, done, dead }
}
const notYours = { code: 'NOT_YOURS' }
// Fails a job until its attempts are used up, and returns the time of the last failure.
function use(id, attempts, now = 0) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    now += 10 * MINUTE
    assert.equal(take(now), id)
    queue.fail(id, 'w', now)
  }
  return now
}

describe('add', () => {
  test('returns whether the job was added', () => {
    assert.equal(add('a'), true)
    assert.equal(add('a'), false, 'it is waiting')
    take(0)
    assert.equal(add('a'), false, 'it is running')
    assert.deepEqual(counts(0), { waiting: 0, running: 1, done: 0, dead: 0 })
  })
  test('replaces a job that is done or dead', () => {
    add('a')
    take(0)
    queue.complete('a', 'w', 0)
    assert.equal(add('a', 1, { attempts: 1 }), true)
    assert.deepEqual(counts(1), { waiting: 1, running: 0, done: 0, dead: 0 })
    take(1)
    queue.fail('a', 'w', 1)
    assert.equal(add('a', 2), true)
    assert.equal(queue.take('w', 2).attempt, 1)
    assert.deepEqual(counts(2), { waiting: 0, running: 1, done: 0, dead: 0 })
  })
  test('needs an id and a type', () => {
    assert.throws(() => queue.add({ type: 'export' }, 0), { code: 'INVALID_JOB' })
    assert.throws(() => queue.add({ id: 'a' }, 0), { code: 'INVALID_JOB' })
    assert.equal(counts(0).waiting, 0)
  })
})

describe('take', () => {
  test('returns the job, or nothing', () => {
    assert.equal(queue.take('w', 0) ?? null, null)
    add('a', 0, { data: { user: 12 } })
    const { id, type, data, attempt } = queue.take('w', 0)
    assert.deepEqual({ id, type, data, attempt }, { id: 'a', type: 'export', data: { user: 12 }, attempt: 1 })
    assert.equal(take(0), undefined)
  })
  test('prefers priority, then runAt, then the order of adding', () => {
    add('later', 0, { runAt: 5 })
    add('second', 0, { runAt: 4 })
    add('third', 0, { runAt: 4 })
    add('low', 0, { priority: -1, runAt: 1 })
    add('high', 0, { priority: 2, runAt: 9 })
    assert.deepEqual([1, 2, 3, 4, 5].map(() => take(10)), ['high', 'second', 'third', 'later', 'low'])
  })
  test('puts a job that replaces another one at the end', () => {
    add('a', 0)
    take(0)
    queue.complete('a', 'w', 0)
    add('b', 0)
    add('a', 0)
    assert.deepEqual([take(0), take(0)], ['b', 'a'])
  })
  test('waits for runAt, which is the time of adding by default', () => {
    add('a', 0, { runAt: 500 })
    assert.equal(take(499), undefined)
    assert.equal(take(500), 'a')
    add('new', 800)
    add('old', 900, { runAt: 700 })
    assert.equal(take(900), 'old')
  })
  test('runs only one job of a group at a time', () => {
    add('a1', 0, { group: 'a' })
    add('a2', 0, { group: 'a' })
    add('b1', 0, { group: 'b' })
    add('none1', 0)
    add('none2', 0)
    assert.deepEqual([take(0), take(0), take(0), take(0), take(0)], ['a1', 'b1', 'none1', 'none2', undefined])
    queue.complete('a1', 'w', 1)
    assert.equal(take(1), 'a2')
  })
})

describe('the 60 seconds of a worker', () => {
  test('end after exactly 60 seconds', () => {
    add('a')
    add('b')
    take(0)
    take(0)
    queue.complete('a', 'w', MINUTE - 1)
    assert.throws(() => queue.complete('b', 'w', MINUTE), notYours)
    assert.deepEqual(counts(MINUTE), { waiting: 1, running: 0, done: 1, dead: 0 })
  })
  test('count as a failure at that moment, even if nobody looks until later', () => {
    add('a')
    take(0)
    assert.equal(take(MINUTE + 10 * SECOND - 1), undefined)
    const again = queue.take('other', MINUTE + 10 * SECOND)
    assert.deepEqual([again.id, again.attempt], ['a', 2])
    // Nobody looks until the second attempt is long over, and its wait of 20 seconds too.
    assert.equal(queue.take('w', 2 * MINUTE + 30 * SECOND).attempt, 3)
  })
  test('free the group of the job', () => {
    add('a1', 0, { group: 'a' })
    add('a2', 0, { group: 'a' })
    take(0)
    assert.equal(take(MINUTE), 'a2')
  })
  test('use up the last attempt', () => {
    add('a', 0, { attempts: 1 })
    take(0)
    assert.deepEqual(counts(MINUTE), { waiting: 0, running: 0, done: 0, dead: 1 })
  })
  test('start again with extend', () => {
    add('a')
    take(0)
    queue.extend('a', 'w', 50 * SECOND)
    queue.extend('a', 'w', 60 * SECOND)
    assert.equal(counts(2 * MINUTE - 1).running, 1)
    assert.equal(counts(2 * MINUTE).running, 0)
  })
})

describe('fail', () => {
  test('waits twice as long each time, up to 5 minutes', () => {
    add('a', 0, { attempts: 9 })
    let now = 0
    for (const seconds of [10, 20, 40, 80, 160, 300, 300]) {
      assert.equal(take(now), 'a')
      queue.fail('a', 'w', now)
      assert.equal(take(now + seconds * SECOND - 1), undefined, `after ${seconds} seconds`)
      now += seconds * SECOND
    }
    assert.equal(queue.take('w', now).attempt, 8)
  })
  test('gives up after 3 attempts, or as many as the job allows', () => {
    add('a')
    assert.deepEqual(counts(use('a', 2)), { waiting: 1, running: 0, done: 0, dead: 0 })
    assert.deepEqual(counts(use('a', 1, HOUR)), { waiting: 0, running: 0, done: 0, dead: 1 })
    add('b', HOUR, { attempts: 1 })
    assert.equal(counts(use('b', 1, 2 * HOUR)).dead, 2)
  })
})

test('only the worker who has the job can extend, complete, or fail it', () => {
  add('a')
  for (const name of ['extend', 'complete', 'fail']) assert.throws(() => queue[name]('a', 'w', 0), notYours, `${name} while it waits`)
  take(0)
  for (const name of ['extend', 'complete', 'fail']) {
    assert.throws(() => queue[name]('a', 'other', 1), notYours, name)
    assert.throws(() => queue[name]('unknown', 'w', 1), notYours, name)
  }
  assert.deepEqual(counts(1), { waiting: 0, running: 1, done: 0, dead: 0 })
  queue.complete('a', 'w', 2)
  assert.throws(() => queue.complete('a', 'w', 2), notYours)
})

describe('retry', () => {
  test('gives a dead job all attempts again, from now on', () => {
    add('a')
    const now = use('a', 3)
    add('b', now + 1)
    assert.equal(queue.retry('a', now + 2), true)
    assert.equal(take(now + 2), 'b', 'its runAt is earlier')
    queue.complete('b', 'w', now + 2)
    assert.equal(queue.take('w', now + 2).attempt, 1)
    queue.fail('a', 'w', now + 2)
    assert.equal(counts(use('a', 1, now)).dead, 0)
    assert.equal(counts(use('a', 1, now + HOUR)).dead, 1)
  })
  test('does nothing for other jobs', () => {
    assert.equal(queue.retry('a', 0), false)
    add('a')
    assert.equal(queue.retry('a', 0), false)
    take(0)
    assert.equal(queue.retry('a', 0), false)
    queue.complete('a', 'w', 0)
    assert.equal(queue.retry('a', 0), false)
    assert.deepEqual(counts(0), { waiting: 0, running: 0, done: 1, dead: 0 })
  })
})

test('forgets done jobs after 24 hours, and never dead ones', () => {
  add('a')
  add('b', 0, { attempts: 1 })
  take(0)
  take(0)
  queue.fail('b', 'w', 0)
  queue.complete('a', 'w', 1000)
  assert.deepEqual(counts(24 * HOUR + 999), { waiting: 0, running: 0, done: 1, dead: 1 })
  assert.deepEqual(counts(24 * HOUR + 1000), { waiting: 0, running: 0, done: 0, dead: 1 })
})
