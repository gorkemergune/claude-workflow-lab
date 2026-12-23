import { parseLines } from './parser.mjs'

const COLUMNS = 4

// The products of a complete file. The last line of a product counts, so there is only one
// of each. It doesn't matter then which batch is saved first.
export async function readProducts(feed) {
  const pieces = []
  for await (const piece of feed) pieces.push(piece)
  const [, ...lines] = parseLines(Buffer.concat(pieces).toString('utf8'))
  const end = lines.pop()
  if (end?.[0] !== '#end') throw new Error("The file isn't complete: the last line is missing")
  if (Number(end[1]) !== lines.length) throw new Error(`The file isn't complete: it has ${lines.length} products instead of ${end[1]}`)

  const products = new Map()
  for (const [index, fields] of lines.entries()) {
    if (fields.length !== COLUMNS) throw new Error(`Product line ${index + 1} has ${fields.length} fields`)
    const [sku, name, price, stock] = fields
    products.set(sku, { sku, name, price: Number(price), stock: Number(stock) })
  }
  return products
}

export function inBatches(products, size) {
  return Array.from({ length: Math.ceil(products.length / size) }, (_, index) => products.slice(index * size, (index + 1) * size))
}
