import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatCents } from '../src/format.mjs'

test('prints amounts', () => {
  assert.equal(formatCents(123456), '€1,234.56')
  assert.equal(formatCents(5), '€0.05')
})
