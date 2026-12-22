import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createShop } from '../src/shop.mjs'
import { createStore } from '../src/store.mjs'

const prices = { lamp: 3900, chair: 12900 }
const open = (records) => createShop({ store: createStore(records), prices })
const lamp = (customer, quantity = 1) => ({ customer, lines: [{ product: 'lamp', quantity }] })

test('sells what is in stock', async () => {
  const shop = open({ 'stock:lamp': 3 })
  const order = await shop.orders.place(lamp('ada', 2))
  assert.equal(order.total, 7800)
  assert.equal(await shop.stock.available('lamp'), 1)
  assert.equal(await shop.loyalty.points('ada'), 78)
})

test('refuses what is not in stock', async () => {
  const shop = open({ 'stock:lamp': 1 })
  await assert.rejects(shop.orders.place(lamp('ada', 2)), { name: 'OutOfStock' })
  assert.equal(await shop.stock.available('lamp'), 1)
})

test('gives back the rest of a failed order', async () => {
  const shop = open({ 'stock:lamp': 5, 'stock:chair': 0 })
  const lines = [{ product: 'lamp', quantity: 2 }, { product: 'chair', quantity: 1 }]
  await assert.rejects(shop.orders.place({ customer: 'ada', lines }), { name: 'OutOfStock' })
  assert.equal(await shop.stock.available('lamp'), 5)
})

test('50 orders at the same moment sell only what is there', async () => {
  const shop = open({ 'stock:lamp': 12 })
  const results = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => shop.orders.place(lamp(`customer-${i}`))))
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 12)
  assert.equal(await shop.stock.available('lamp'), 0)
})

test('orders that arrive one after the other sell only what is there', async () => {
  const shop = open({ 'stock:lamp': 12 })
  const results = await Promise.allSettled(
    Array.from({ length: 40 }, async (_, i) => {
      await delay(i * 3)
      return shop.orders.place(lamp(`customer-${i}`))
    }),
  )
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 12)
})
