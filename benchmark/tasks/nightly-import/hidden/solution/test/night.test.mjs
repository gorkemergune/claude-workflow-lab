import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { importProducts } from '../src/import.mjs'

const sample = readFileSync(new URL('../data/sample.csv', import.meta.url))
const cut = (buffer, size) => Array.from({ length: Math.ceil(buffer.length / size) }, (_, index) => buffer.subarray(index * size, (index + 1) * size))
const names = ['Desk lamp', 'Shelf 19" deep; grey', 'Büroklammern, 100 Stück']

// A shop that takes longer for the first batches than for the later ones.
function slowShop(fail = () => null) {
  const products = new Map()
  const discontinued = []
  let calls = 0
  return {
    products,
    discontinued,
    async save(list) {
      const call = ++calls
      await wait(Math.max(1, 20 - call * 5))
      const code = fail(call)
      if (code) throw Object.assign(new Error(code), { code })
      for (const product of list) products.set(product.sku, product)
    },
    skus: async () => ['old', ...products.keys()],
    discontinue: async (skus) => discontinued.push(...skus),
  }
}
const start = (feed, shop) => importProducts({ feed, shop, batchSize: 1, pause: 1, log: () => {} })

test('a download can arrive in pieces of any size', async () => {
  for (let size = 1; size < 40; size++) {
    const shop = slowShop()
    await start(cut(sample, size), shop)
    assert.deepEqual([...shop.products.values()].map(({ name }) => name).sort(), [...names].sort(), `pieces of ${size}`)
    assert.equal(shop.products.get('A-1001').price, 2290)
  }
})

test('nothing is discontinued if the file or the saving is incomplete', async () => {
  const cases = [
    [sample.subarray(0, sample.length - 8), () => null],
    [Buffer.from(sample.toString().replace('#end;4', '#end;5')), () => null],
    [sample, () => 'BUSY'],
    [sample, (call) => (call === 2 ? 'INVALID' : null)],
  ]
  for (const [file, fail] of cases) {
    const shop = slowShop(fail)
    await assert.rejects(start([file], shop))
    assert.deepEqual(shop.discontinued, [])
  }
})

test('a timeout is tried again', async () => {
  const shop = slowShop((call) => (call < 3 ? 'TIMEOUT' : null))
  await start([sample], shop)
  assert.equal(shop.products.size, 3)
  assert.deepEqual(shop.discontinued, ['old'])
})
