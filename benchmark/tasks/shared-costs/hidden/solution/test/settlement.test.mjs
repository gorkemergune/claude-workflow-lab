import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createSettlement } from '../src/settlement.mjs'

const tenancy = (tenant, from, to = null) => ({ tenant, from, to, persons: [{ from, count: 1 }], advances: [{ from: from.slice(0, 7), cents: 10000 }] })
const settle = (flats, costs, units = [['2027-12-31', 100]]) => createSettlement({ flats, years: { 2027: { costs, meters: Object.fromEntries(flats.map(({ id }) => [id, units.map(([date, count]) => ({ date, units: count }))])) } } }, 2027)
const centsOf = ({ parties, landlord }) => [...parties, landlord].map(({ total }) => total)

test('gives the missing cents to those who lost the most, and first to the first', () => {
  const flats = ['1', '2', '3'].map((id) => ({ id, area: 50, tenancies: [tenancy(id, '2020-01-01')] }))
  assert.deepEqual(centsOf(settle(flats, [{ name: 'a', cents: 101, by: 'flat' }])), [34, 34, 33, 0])
})

test('the landlord pays for empty days, and more for heating in winter', () => {
  const flats = [{ id: '1', area: 50, tenancies: [tenancy('A', '2027-01-01', '2027-01-31')] }]
  assert.deepEqual(centsOf(settle(flats, [{ name: 'a', cents: 36500, by: 'person' }])), [3100, 33400])
  // 30% x 31 / 365 and 70% x 170 / 1000 of 100,000
  assert.deepEqual(centsOf(settle(flats, [{ name: 'a', cents: 100000, by: 'heating' }])), [14448, 85552])
})

test('a reading divides the year, and a cost can cover a part of it', () => {
  const flats = [{ id: '1', area: 50, tenancies: [tenancy('A', '2027-01-01', '2027-01-31')] }]
  const readings = [['2027-01-31', 300], ['2027-12-31', 700]]
  assert.deepEqual(centsOf(settle(flats, [{ name: 'a', cents: 365000, by: 'heating' }], readings)), [85950, 279050]) // 9,300 + 76,650
  assert.deepEqual(centsOf(settle(flats, [{ name: 'a', cents: 5900, by: 'area', from: '2027-01-01', to: '2027-02-28' }])), [3100, 2800])
})

test('every cost of the building is divided completely', () => {
  const building = JSON.parse(readFileSync(new URL('../data/building.json', import.meta.url), 'utf8'))
  const { parties, landlord } = createSettlement(building, 2027)
  building.years[2027].costs.forEach(({ cents }, index) => assert.equal([...parties, landlord].reduce((sum, { shares }) => sum + shares[index].cents, 0), cents))
  for (const { total, advances, balance } of parties) assert.equal(balance, total - advances)
})
