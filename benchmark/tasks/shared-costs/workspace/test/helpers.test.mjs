import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, daysInMonth, isLeapYear } from '../src/dates.mjs'
import { euros } from '../src/format.mjs'

test('knows leap years', () => {
  assert.deepEqual([2027, 2028, 2100].map(isLeapYear), [false, true, false])
  assert.deepEqual([daysInMonth(2027, 2), daysInMonth(2028, 2), daysInMonth(2027, 12)], [28, 29, 31])
  assert.equal(addDays('2027-12-31', 1), '2028-01-01')
})

test('writes amounts', () => assert.equal(euros(-123456), '-1,234.56 EUR'))
