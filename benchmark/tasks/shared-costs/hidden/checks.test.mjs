// Every number here was calculated twice, in different ways and in two languages.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { randomBuilding, settle } from './reference.mjs'

const project = process.env.PROJECT ?? ''
const calculate = async (building, year) => (await import(pathToFileURL(path.join(project, 'src/settlement.mjs')))).createSettlement(structuredClone(building), year)

const tenancy = (tenant, from, to = null, { persons = [[from, 1]], advances = [[from.slice(0, 7), 10_000]] } = {}) => ({ tenant, from, to, persons: persons.map(([since, count]) => ({ from: since, count })), advances: advances.map(([since, cents]) => ({ from: since, cents })) })
const flat = (id, area, ...tenancies) => ({ id, area, tenancies })
const always = (name, more) => tenancy(name, '2020-01-01', null, more)
// "units" has the readings of a flat, as [date, units]. Without them, it is one for the whole year.
const building = (flats, costs, { year = 2027, units = {} } = {}) => ({
  flats,
  years: {
    [year]: {
      costs: costs.map(([by, cents, more], index) => ({ name: `Cost ${index + 1}`, cents, by, ...more })),
      meters: Object.fromEntries(flats.map(({ id }) => [id, (units[id] ?? [[`${year}-12-31`, 100]]).map(([date, count]) => ({ date, units: count }))])),
    },
  },
})
const sharesOf = ({ parties, landlord }, index = 0) => [...parties, landlord].map(({ shares }) => shares[index].cents)
// Compares with numbers that are written down here, and those with the reference.
async function assertShares(data, expected, year = 2027) {
  assert.deepEqual(sharesOf(settle(data, year)), expected)
  assert.deepEqual(sharesOf(await calculate(data, year)), expected)
}

test('a cost by flat or by area, with everyone there all year', async () => {
  const flats = [flat('1', 60, always('A')), flat('2', 30, always('B')), flat('3', 10.5, always('C'))]
  await assertShares(building(flats, [['flat', 90_000]]), [30_000, 30_000, 30_000, 0])
  await assertShares(building(flats, [['area', 201_000]]), [120_000, 60_000, 21_000, 0])
})
test('the landlord pays for the days on which a flat is empty', async () => {
  const flats = [flat('1', 50, tenancy('A', '2027-01-01', '2027-03-31'), tenancy('B', '2027-04-10', '2027-12-31')), flat('2', 50, always('C'))]
  await assertShares(building(flats, [['area', 73_000]]), [9_000, 26_600, 36_500, 900])
})
test('persons can change during the year, and an empty flat counts as one', async () => {
  const flats = [flat('1', 50, always('A', { persons: [['2020-01-01', 5], ['2025-06-01', 1], ['2027-07-01', 3]] })), flat('2', 80, tenancy('B', '2027-02-01', null, { persons: [['2027-02-01', 2]] }))]
  // A: 181 x 1 + 184 x 3 = 733. B: 334 x 2 = 668. Empty: 31.
  await assertShares(building(flats, [['person', 143_200]]), [73_300, 66_800, 3_100])
})
test('heating depends on the season', async () => {
  const flats = [flat('1', 50, tenancy('A', '2027-01-01', '2027-02-28'), tenancy('B', '2027-03-01', '2027-08-15'), tenancy('C', '2027-08-16'))]
  // B: 30% x 168 / 365, and 70% x (130 + 80 + 40 + 2 x 40/3 + 15/31 x 40/3) / 1,000
  await assertShares(building(flats, [['heating', 1_000_000]]), [272_493, 336_265, 391_242, 0])
})
test('heating of several flats depends on area and consumption', async () => {
  const flats = [flat('1', 40, always('A')), flat('2', 60, tenancy('B', '2027-01-01', '2027-06-30'))]
  // 583.33 of the 1,000 parts of flat 2 are for B, and 181 of 365 days.
  await assertShares(building(flats, [['heating', 1_000_000]], { units: { 1: [['2027-12-31', 900]], 2: [['2027-12-31', 2100]] } }), [330_000, 375_094, 294_906])
})
test('units are spread over the days of their own reading', async () => {
  const flats = [flat('1', 50, tenancy('A', '2027-01-01', '2027-01-31'), tenancy('B', '2027-03-01'))]
  // A: 30% x 31 / 365 and 70% x 300 / 1,000. Empty: 30% x 28 / 365 and 70% x 400 / 1,000 x 150 / 280.
  await assertShares(building(flats, [['heating', 365_000]], { units: { 1: [['2027-01-31', 300], ['2027-03-31', 400], ['2027-12-31', 300]] } }), [85_950, 215_900, 63_150])
})
test('a cost can cover a part of the year', async () => {
  const flats = [flat('1', 50, tenancy('A', '2027-01-01', '2027-05-31'), tenancy('B', '2027-06-11')), flat('2', 50, always('C', { persons: [['2020-01-01', 1], ['2027-06-01', 2]] }))]
  const period = { from: '2027-05-01', to: '2027-06-30' }
  // May has 31 days and June 30, of which 10 are empty.
  await assertShares(building(flats, [['flat', 12_200, period]]), [3_100, 2_000, 6_100, 1_000])
  await assertShares(building(flats, [['person', 15_200, period]]), [3_100, 2_000, 9_100, 1_000])
  const heating = building(flats, [['heating', 100_000, period]], { units: { 1: [['2027-05-31', 570], ['2027-12-31', 430]], 2: [['2027-12-31', 1000]] } })
  await assertShares(heating, sharesOf(settle(heating, 2027)))
})
test('a cost can be for some flats only', async () => {
  const flats = [flat('1', 50, always('A')), flat('2', 50, tenancy('B', '2027-01-01', '2027-06-30')), flat('3', 25, tenancy('C', '2027-07-01'))]
  await assertShares(building(flats, [['area', 109_500, { flats: ['2', '3'] }]]), [0, 36_200, 18_400, 54_900])
  await assertShares(building(flats, [['person', 36_500, { flats: ['1'] }]]), [36_500, 0, 0, 0])
})
test('a leap year has 366 days', async () => {
  const flats = [flat('1', 50, tenancy('A', '2028-02-01', '2028-02-29'), tenancy('B', '2028-03-01'))]
  await assertShares(building(flats, [['flat', 36_600]], { year: 2028 }), [2_900, 30_600, 3_100], 2028)
  const heating = building(flats, [['heating', 366_000]], { year: 2028 })
  await assertShares(heating, sharesOf(settle(heating, 2028)), 2028)
})
test('missing cents go to those who lost the most, and first to the first', async () => {
  const thirds = ['1', '2', '3'].map((id) => flat(id, 33.3, always(id)))
  await assertShares(building(thirds, [['area', 100]]), [34, 33, 33, 0])
  await assertShares(building(thirds, [['area', 101]]), [34, 34, 33, 0])
  await assertShares(building([flat('1', 10, always('A')), flat('2', 27, always('B')), flat('3', 63, always('C'))], [['area', 11]]), [1, 3, 7, 0])
  await assertShares(building([flat('1', 50, tenancy('A', '2027-01-01', '2027-07-02')), flat('2', 50, always('B'))], [['flat', 5]]), [1, 3, 1])
})
test('exact thirds and equal remainders are recognised', async () => {
  // Equal by the rules, but not with ordinary decimal numbers.
  let compared = 0
  for (let areas = 1; areas <= 60; areas++) {
    const flats = [flat('1', areas / 10, always('A')), flat('2', areas / 5, always('B')), flat('3', (areas * 3) / 10, always('C')), flat('4', (areas * 6) / 10, tenancy('D', '2027-06-01', '2027-08-31'))].map((each) => ({ ...each, area: Math.round(each.area * 100) / 100 }))
    const data = building(flats, [['area', 1000 + areas * 7], ['heating', 5000 + areas]])
    const [right, now] = [settle(data, 2027), await calculate(data, 2027)]
    for (const index of [0, 1]) assert.deepEqual(sharesOf(now, index), sharesOf(right, index), `areas from ${areas / 10}`)
    compared++
  }
  assert.equal(compared, 60)
})
test('advances: full months, parts of months, and changes', async () => {
  const flats = [
    flat('1', 50, always('A', { advances: [['2020-01', 9_000], ['2027-04', 10_000], ['2028-01', 99_000]] })),
    flat('2', 50, tenancy('B', '2027-02-15', '2027-04-10', { advances: [['2027-02', 10_001]] })),
    flat('3', 50, tenancy('C', '2027-06-16', '2027-06-30', { advances: [['2027-06', 10_001]] })),
  ]
  const { parties } = await calculate(building(flats, [['flat', 300]]), 2027)
  // B: 10,001 x 14 / 28 = 5,000.5, 10,001, and 10,001 x 10 / 30 = 3,333.67. C: 5,000.5
  assert.deepEqual(parties.map(({ advances }) => advances), [117_000, 18_336, 5_001])
  for (const { total, advances, balance } of parties) assert.equal(balance, total - advances)
})
test('the new advance is rounded up to whole euros', async () => {
  const flats = [flat('1', 50, always('A')), flat('2', 50, tenancy('B', '2027-07-20'))]
  for (const [cents, right] of [[240_000, 10_000], [240_002, 10_100], [239_998, 10_000]]) {
    const { parties } = await calculate(building(flats.slice(0, 1).concat(flat('2', 50, always('C'))), [['flat', cents]]), 2027)
    assert.deepEqual(parties.map(({ newAdvance }) => newAdvance), [right, right])
  }
  // 165 of 365 days: 16,500 for them is 36,500 for a year, or 3,041.67 for a month.
  const { parties } = await calculate(building(flats, [['flat', 73_000]]), 2027)
  assert.deepEqual(parties.map(({ total, newAdvance }) => [total, newAdvance]), [[36_500, 3_100], [16_500, 3_100]])
})
test('the advance stays the same after less than 90 days, and ends with the tenancy', async () => {
  const flats = [flat('1', 50, tenancy('A', '2020-01-01', '2027-10-02'), tenancy('B', '2027-10-03', null, { advances: [['2027-10', 12_345], ['2027-12', 13_333], ['2028-01', 14_000]] })), flat('2', 50, tenancy('C', '2027-10-04', null, { advances: [['2027-10', 12_345]] })), flat('3', 50, tenancy('D', '2027-02-01', '2027-12-31')), flat('4', 50, tenancy('E', '2027-02-01', '2027-12-30'))]
  const data = building(flats, [['flat', 400_000]])
  assert.deepEqual(settle(data, 2027).parties.map(({ days, newAdvance }) => [days, newAdvance]), [[275, null], [90, 8400], [89, 12_345], [334, 8400], [333, null]])
  assert.deepEqual((await calculate(data, 2027)).parties.map(({ days, newAdvance }) => [days, newAdvance]), [[275, null], [90, 8400], [89, 12_345], [334, 8400], [333, null]])
})
test('the parties are in order, with their days in this year', async () => {
  const flats = [flat('9', 50, tenancy('Late', '2027-05-01'), tenancy('Next year', '2028-06-01'), tenancy('Early', '2020-01-01', '2027-04-30')), flat('2', 50, tenancy('Gone', '2015-01-01', '2026-12-31'), tenancy('Last day', '2027-12-31'))]
  const { year, parties } = await calculate(building(flats, [['flat', 365]]), 2027)
  assert.equal(year, 2027)
  assert.deepEqual(parties.map(({ flat: id, tenant, from, to, days }) => [id, tenant, from, to, days]), [['9', 'Early', '2027-01-01', '2027-04-30', 120], ['9', 'Late', '2027-05-01', '2027-12-31', 245], ['2', 'Last day', '2027-12-31', '2027-12-31', 1]])
})
test('the settlement for 2027 is right to the cent', async () => {
  const own = JSON.parse(readFileSync(path.join(project, 'data/building.json'), 'utf8'))
  const right = JSON.parse(readFileSync(path.join(import.meta.dirname, 'settlement-2027.json'), 'utf8'))
  assert.deepEqual(await calculate(own, 2027), right)
})
test('200 other buildings are right to the cent', async () => {
  for (let seed = 1; seed <= 200; seed++) {
    const year = 2026 + (seed % 4)
    const data = randomBuilding(seed, year)
    assert.deepEqual(await calculate(data, year), settle(data, year), `building ${seed}`)
  }
})
test('the command prints the settlement', () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(project, 'src/cli.mjs'), '2027'], { encoding: 'utf8', timeout: 20_000 })
  assert.equal(status, 0, stderr)
  assert.match(stdout, /^Flat 1, Alder, 2027-01-01 to 2027-06-30\n[\s\S]*Paid by the landlord: [\d,.]+ EUR\n$/)
})
