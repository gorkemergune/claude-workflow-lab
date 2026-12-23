import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { importProducts } from '../src/import.mjs'

const sample = readFileSync(new URL('../data/sample.csv', import.meta.url))

function createShop(...skus) {
  const products = new Map(skus.map((sku) => [sku, { sku }]))
  return {
    products,
    save: async (list) => list.forEach((product) => products.set(product.sku, product)),
    skus: async () => [...products.keys()],
    discontinue: async (gone) => gone.forEach((sku) => products.delete(sku)),
  }
}

test('imports a file', async () => {
  const shop = createShop('A-1001', 'A-0999')
  assert.deepEqual(await importProducts({ feed: [sample], shop }), { products: 3, discontinued: 1 })
  assert.deepEqual([...shop.products.values()], [
    { sku: 'A-1001', name: 'Desk lamp', price: 2290, stock: 14 },
    { sku: 'A-1002', name: 'Shelf 19" deep; grey', price: 5900, stock: 3 },
    { sku: 'A-1003', name: 'Büroklammern, 100 Stück', price: 190, stock: 820 },
  ])
})

test('tries again if the shop is busy', async () => {
  const shop = createShop()
  const { save } = shop
  let calls = 0
  shop.save = (list) => (++calls === 1 ? Promise.reject(Object.assign(new Error('Busy'), { code: 'BUSY' })) : save(list))
  await importProducts({ feed: [sample], shop, parallel: 1, pause: 1, log: () => {} })
  assert.equal(shop.products.size, 3)
})
