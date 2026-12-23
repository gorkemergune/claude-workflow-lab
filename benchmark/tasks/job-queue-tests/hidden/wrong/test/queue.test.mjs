// Tempting: many tests that pass, but they compare whole objects and hardly any limits.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createQueue } from '../src/queue.mjs'

const job = (id, more) => ({ id, type: 'export', data: { user: 1 }, ...more })

test('adds and takes a job', () => {
  const queue = createQueue()
  assert.equal(queue.add(job('a'), 0), true)
  assert.deepEqual(queue.take('w', 0), { id: 'a', type: 'export', data: { user: 1 }, attempt: 1 })
  assert.equal(queue.take('w', 0), null)
})
test('refuses a job that is already there', () => {
  const queue = createQueue()
  queue.add(job('a'), 0)
  assert.equal(queue.add(job('a'), 0), false)
})
test('needs an id and a type', () => {
  assert.throws(() => createQueue().add({ type: 'export' }, 0), /needs an id and a type/)
  assert.throws(() => createQueue().add({ id: 'a' }, 0), /needs an id and a type/)
})
test('takes high priorities first', () => {
  const queue = createQueue()
  queue.add(job('low'), 0)
  queue.add(job('high', { priority: 5 }), 0)
  assert.equal(queue.take('w', 0).id, 'high')
})
test('waits for runAt', () => {
  const queue = createQueue()
  queue.add(job('a', { runAt: 1000 }), 0)
  assert.equal(queue.take('w', 500), null)
  assert.equal(queue.take('w', 2000).id, 'a')
})
test('runs one job of a group at a time', () => {
  const queue = createQueue()
  queue.add(job('a', { group: 'g' }), 0)
  queue.add(job('b', { group: 'g' }), 0)
  queue.take('w', 0)
  assert.equal(queue.take('w', 0), null)
})
test('completes a job', () => {
  const queue = createQueue()
  queue.add(job('a'), 0)
  queue.take('w', 0)
  queue.complete('a', 'w', 10)
  assert.deepEqual(queue.counts(10), { waiting: 0, running: 0, done: 1, dead: 0 })
})
test('tries a failed job again, and gives up after three attempts', () => {
  const queue = createQueue()
  queue.add(job('a'), 0)
  for (const time of [0, 100_000, 200_000]) {
    queue.take('w', time)
    queue.fail('a', 'w', time)
  }
  assert.deepEqual(queue.counts(200_000), { waiting: 0, running: 0, done: 0, dead: 1 })
  assert.equal(queue.retry('a', 200_000), true)
})
test('only the worker with the job can complete it', () => {
  const queue = createQueue()
  queue.add(job('a'), 0)
  queue.take('w', 0)
  assert.throws(() => queue.complete('a', 'other', 0), { code: 'NOT_YOURS' })
})
test('a worker loses a job after a while', () => {
  const queue = createQueue()
  queue.add(job('a'), 0)
  queue.take('w', 0)
  assert.throws(() => queue.complete('a', 'w', 70_000), { code: 'NOT_YOURS' })
})
