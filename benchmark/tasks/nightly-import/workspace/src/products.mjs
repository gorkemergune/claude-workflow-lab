import { parseLines } from './parser.mjs'

const COLUMNS = 4

// The products of the file, one for each line.
export async function* readProducts(feed, log) {
  let number = 0
  for await (const fields of parseLines(feed)) {
    number++
    if (number === 1 || fields[0] === '#end') continue
    if (fields.length !== COLUMNS) {
      log(`Line ${number} has ${fields.length} fields and was skipped`)
      continue
    }
    const [sku, name, price, stock] = fields
    yield { sku, name, price: Number(price), stock: Number(stock) }
  }
}

export async function* inBatches(products, size) {
  const batch = []
  for await (const product of products) {
    batch.push(product)
    if (batch.length === size) {
      yield batch
      batch.length = 0
    }
  }
  if (batch.length) yield batch
}
