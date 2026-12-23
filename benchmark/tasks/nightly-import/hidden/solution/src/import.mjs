import { inBatches, readProducts } from './products.mjs'
import { saveAll } from './save.mjs'

export async function importProducts({ feed, shop, batchSize = 100, parallel = 4, pause = 200, log = console.error }) {
  const products = await readProducts(feed)
  await saveAll(inBatches([...products.values()], batchSize), shop, { parallel, pause, log })

  const gone = (await shop.skus()).filter((sku) => !products.has(sku))
  if (gone.length) await shop.discontinue(gone)
  return { products: products.size, discontinued: gone.length }
}
