import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const load = (file) => import(pathToFileURL(path.join(process.env.PROJECT, file)))
const open = async (records, options) => {
  const [{ createShop }, { createStore }] = [await load('src/shop.mjs'), await load('src/store.mjs')]
  return createShop({ store: createStore(records, options), prices: { lamp: 3900, chair: 12900 } })
}
const lamp = (customer, quantity = 1) => ({ customer, lines: [{ product: 'lamp', quantity }] })
const sold = (results) => results.filter(({ status }) => status === 'fulfilled').length
const spread = (count, gap, start) => Promise.allSettled(Array.from({ length: count }, (_, i) => delay(i * gap).then(() => start(i))))

test('orders that arrive a moment apart never oversell', async () => {
  for (const gap of [1, 3, 5]) {
    const shop = await open({ 'stock:lamp': 12 })
    assert.equal(sold(await spread(40, gap, (i) => shop.orders.place(lamp(`c${i}`)))), 12, `gap ${gap}`)
    assert.equal(await shop.stock.available('lamp'), 0)
  }
})
test('orders in waves never oversell', async () => {
  const shop = await open({ 'stock:lamp': 12 }, { latency: 4 })
  const waves = [0, 0, 0, 9, 9, 17, 17, 17, 26, 34, 34, 43, 51, 51, 60, 68, 77, 77, 85, 94]
  assert.equal(sold(await Promise.allSettled(waves.map((at, i) => delay(at).then(() => shop.orders.place(lamp(`c${i}`)))))), 12)
})
test('loyalty points are not lost either', async () => {
  const shop = await open({ 'stock:lamp': 1000 })
  for (const { status, reason } of await spread(30, 3, () => shop.loyalty.add('ada', 1000))) assert.equal(status, 'fulfilled', reason)
  assert.equal(await shop.loyalty.points('ada'), 300)
})
test('keep: 50 orders at the same moment sell what is there', async () => {
  const shop = await open({ 'stock:lamp': 12 })
  assert.equal(sold(await spread(50, 0, (i) => shop.orders.place(lamp(`c${i}`)))), 12)
})
test('keep: a failed order gives back what it reserved', async () => {
  const shop = await open({ 'stock:lamp': 5, 'stock:chair': 0 })
  const lines = [{ product: 'lamp', quantity: 2 }, { product: 'chair', quantity: 1 }]
  await assert.rejects(shop.orders.place({ customer: 'ada', lines }), { name: 'OutOfStock' })
  assert.equal(await shop.stock.available('lamp'), 5)
  assert.equal((await shop.orders.place(lamp('ada', 5))).total, 19500)
})
test('keep: different products do not wait for each other', async () => {
  const slow = await open({ 'stock:lamp': 100, 'stock:chair': 1 }, { latency: 15 })
  const many = spread(12, 0, (i) => slow.stock.reserve('lamp', 1))
  let isWaiting = true
  many.then(() => (isWaiting = false))
  await slow.stock.reserve('chair', 1)
  assert.ok(isWaiting, 'the chair had to wait for all lamps')
  await many
})
