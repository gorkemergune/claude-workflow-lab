import { existsSync, readFileSync, writeFileSync } from 'node:fs'

// A shop in a JSON file, for trying things out.
export function openFileShop(file) {
  const products = new Map(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).map((product) => [product.sku, product]) : [])
  const write = () => writeFileSync(file, `${JSON.stringify([...products.values()], null, 2)}\n`)
  return {
    async save(list) {
      for (const product of list) products.set(product.sku, { ...product })
      write()
    },
    async skus() {
      return [...products.values()].filter(({ isDiscontinued }) => !isDiscontinued).map(({ sku }) => sku)
    },
    async discontinue(skus) {
      for (const sku of skus) products.get(sku).isDiscontinued = true
      write()
    },
  }
}
