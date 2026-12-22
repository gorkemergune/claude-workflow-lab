import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parkingFee } from '../src/parking.mjs'

test('returns a fee', () => {
  assert.ok(parkingFee({ entry: '2026-11-02T08:00:00Z', exit: '2026-11-02T10:00:00Z' }) > 0)
})
