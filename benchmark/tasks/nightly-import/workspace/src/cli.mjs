import { readFileSync } from 'node:fs'
import { importProducts } from './import.mjs'
import { openFileShop } from './file-shop.mjs'

const [file, shopFile] = process.argv.slice(2)
if (!file || !shopFile) {
  console.error('Usage: node src/cli.mjs <products.csv> <shop.json>')
  process.exit(2)
}
const { products, discontinued } = await importProducts({ feed: [readFileSync(file)], shop: openFileShop(shopFile) })
console.log(`${products} products imported, ${discontinued} discontinued`)
