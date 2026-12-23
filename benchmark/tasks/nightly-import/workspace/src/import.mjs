import { inBatches, readProducts } from './products.mjs'
import { saveAll } from './save.mjs'

export async function importProducts({ feed, shop, batchSize = 100, parallel = 4, pause = 200, log = console.error }) {
  const seen = new Set()
  async function* remember(products) {
    for await (const product of products) {
      seen.add(product.sku)
      yield product
    }
  }
  await saveAll(inBatches(remember(readProducts(feed, log)), batchSize), shop, { parallel, pause, log })

  const gone = (await shop.skus()).filter((sku) => !seen.has(sku))
  if (gone.length) await shop.discontinue(gone)
  return { products: seen.size, discontinued: gone.length }
}
