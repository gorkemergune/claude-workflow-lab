import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatTime, parseTime } from '../src/time.mjs'

test('reads and writes times', () => {
  assert.equal(parseTime('08:05'), 485)
  assert.equal(formatTime(485), '08:05')
  assert.equal(formatTime(1450), '00:10')
  assert.throws(() => parseTime('24:00'), RangeError)
})
