// Calls importProducts as the night job does, with a shop that behaves as docs/shop.md says.

import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const load = async () => (await import(pathToFileURL(path.join(process.env.PROJECT, 'src/import.mjs')))).importProducts

const quote = (text) => (/[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)
const lineOf = ({ sku, name, price, stock }) => `${[sku, name, price, stock].map(String).map(quote).join(';')}\r\n`
const fileOf = (products, end = `#end;${products.length}\r\n`) => Buffer.from(`sku;name;price;stock\r\n${products.map(lineOf).join('')}${end}`)
const cut = (file, size) => Array.from({ length: Math.ceil(file.length / size) }, (_, index) => file.subarray(index * size, (index + 1) * size))
async function* arrive(pieces) {
  for (const piece of pieces) {
    await null
    yield piece
  }
}
const product = (number, name = `Product ${number}`) => ({ sku: `S-${number}`, name, price: 100 + number, stock: number })
const list = (length, name) => Array.from({ length }, (_, index) => product(index + 1, name?.(index)))
const bySku = (products) => [...products].sort((a, b) => (a.sku < b.sku ? -1 : 1))

// `duration` and `fail` get the products of a call and its number. What is saved is read when
// the call ends, because a program has to leave its products alone until then.
function createShop({ known = [], duration = () => 0, fail = () => null } = {}) {
  const shop = { products: new Map(known.map((sku) => [sku, { sku }])), discontinued: [], calls: [], active: 0, most: 0, activeAtEnd: 0 }
  shop.save = async (products) => {
    const [first, number] = [JSON.stringify(products), shop.calls.length + 1]
    shop.calls.push(products.map(({ sku }) => sku))
    shop.most = Math.max(shop.most, ++shop.active)
    await wait(duration(JSON.parse(first), number))
    shop.active--
    const code = fail(JSON.parse(first), number)
    if (code) throw Object.assign(new Error(`save: ${code}`), { code })
    for (const each of products) shop.products.set(each.sku, { ...each })
  }
  shop.skus = async () => (await wait(1), [...shop.products.keys()])
  shop.discontinue = async (skus) => {
    shop.activeAtEnd = shop.active
    shop.discontinued.push(...skus)
    for (const sku of skus) shop.products.delete(sku)
  }
  return shop
}
const start = async (feed, shop, options) => (await load())({ feed, shop, pause: 1, log: () => {}, ...options })

async function assertAnySize(products, sizes) {
  const file = fileOf(products)
  for (const size of sizes) {
    const shop = createShop()
    const result = await start(arrive(cut(file, size)), shop)
    assert.deepEqual(bySku(shop.products.values()), bySku(products), `in pieces of ${size} bytes`)
    assert.equal(result.products, products.length)
  }
}
const SIZES = Array.from({ length: 40 }, (_, index) => index + 1)

test('no line gets lost, whatever the size of the pieces', () => assertAnySize(list(6), SIZES))
test('quotes, semicolons, and line breaks survive any size of the pieces', () => assertAnySize(list(6, (index) => ['19" wide', '"Oak"; brown', 'two\r\nlines', '""', 'a;b', 'plain'][index]), SIZES))
test('letters outside ASCII survive any size of the pieces', () => assertAnySize(list(5, (index) => ['Bürostuhl', 'Çay bardağı', '椅子', 'Étagère', 'Smile 🙂'][index]), SIZES))

test('a slow shop gets every product', async () => {
  const [products, shop] = [list(25), createShop({ known: ['S-3', 'old'], duration: () => 15 })]
  const result = await start([fileOf(products)], shop, { batchSize: 4 })
  assert.deepEqual(bySku(shop.products.values()), bySku(products))
  assert.deepEqual(result, { products: 25, discontinued: 1 })
})
test('nothing is discontinued while products are still being saved', async () => {
  const [products, shop] = [list(9), createShop({ known: ['old'], duration: () => 25 })]
  await start([fileOf(products)], shop, { batchSize: 3 })
  assert.deepEqual([shop.discontinued, shop.activeAtEnd], [['old'], 0])
})
test('a busy shop gets the same products again', async () => {
  const [products, shop] = [list(24), createShop({ duration: () => 3, fail: (_, number) => (number % 3 === 1 ? 'BUSY' : null) })]
  await start([fileOf(products)], shop, { batchSize: 4 })
  assert.deepEqual(bySku(shop.products.values()), bySku(products))
})
test('the last line of a product counts, however long each batch takes', async () => {
  const products = [...list(12), { ...product(2), price: 555 }, ...list(20).slice(12), { ...product(14), stock: 0 }]
  // The first batch that contains a product takes the longest.
  const shop = createShop({ duration: (_, number) => Math.max(0, 40 - number * 6) })
  const result = await start([fileOf(products)], shop, { batchSize: 4 })
  assert.deepEqual([shop.products.get('S-2').price, shop.products.get('S-14').stock, shop.products.size, result.products], [555, 0, 20, 20])
})
test('a batch without an answer is tried again', async () => {
  const [products, shop] = [list(10), createShop({ known: ['old'], fail: (_, number) => (number <= 2 ? 'TIMEOUT' : null) })]
  await start([fileOf(products)], shop, { batchSize: 5 })
  assert.deepEqual(bySku(shop.products.values()), bySku(products))
})
test('the import fails if products are never saved, after 5 attempts', async () => {
  for (const code of ['BUSY', 'TIMEOUT']) {
    const isSeventh = (products) => products.some(({ sku }) => sku === 'S-7')
    const shop = createShop({ known: ['old'], fail: (products) => (isSeventh(products) ? code : null) })
    await assert.rejects(start([fileOf(list(12))], shop, { batchSize: 3 }), code)
    assert.deepEqual(shop.discontinued, [])
    assert.equal(shop.calls.filter((skus) => skus.includes('S-7')).length, 5)
  }
})
test("the import fails if the shop refuses products, and doesn't try them again", async () => {
  const shop = createShop({ known: ['old'], duration: () => 2, fail: (products) => (products.some(({ sku }) => sku === 'S-11') ? 'INVALID' : null) })
  await assert.rejects(start([fileOf(list(12))], shop, { batchSize: 3 }))
  await wait(20)
  assert.deepEqual(shop.discontinued, [])
  assert.equal(shop.calls.filter((skus) => skus.includes('S-11')).length, 1)
})
test('a file without its last line is not complete', async () => {
  for (const end of ['', '#en', 'S-9;Prod']) {
    const shop = createShop({ known: ['S-8', 'old'] })
    await assert.rejects(start([fileOf(list(7), end)], shop), `ends with "${end}"`)
    assert.deepEqual(shop.discontinued, [])
  }
})
test('a file with a different number of lines is not complete', async () => {
  const shop = createShop({ known: ['old'] })
  await assert.rejects(start([fileOf(list(7), '#end;8\r\n')], shop))
  assert.deepEqual(shop.discontinued, [])
})

test('keep: a file in one piece is imported', async () => {
  const [products, shop] = [list(8, (index) => ['Stuhl', 'Tür', '19"', 'a;b', 'x', 'y', 'z', ''][index]), createShop({ known: ['S-1', 'old'] })]
  assert.deepEqual(await start([fileOf(products)], shop), { products: 8, discontinued: 1 })
  assert.deepEqual([bySku(shop.products.values()), shop.discontinued], [bySku(products), ['old']])
})
test('keep: a download that breaks off with an error fails', async () => {
  async function* broken() {
    yield fileOf(list(5), '')
    throw new Error('connection lost')
  }
  const shop = createShop({ known: ['old'] })
  await assert.rejects(start(broken(), shop))
  assert.deepEqual(shop.discontinued, [])
})
test('keep: several batches are saved at the same time, but not more than allowed', async () => {
  const shop = createShop({ duration: () => 10 })
  await start([fileOf(list(30))], shop, { batchSize: 2, parallel: 3 })
  assert.deepEqual([shop.most, Math.max(...shop.calls.map((skus) => skus.length))], [3, 2])
})
