export class OutOfStock extends Error {
  constructor(product, available) {
    super(`Only ${available} of ${product} left`)
    this.name = 'OutOfStock'
    this.product = product
  }
}

export function createStock({ store, withLock }) {
  let last = Promise.resolve()
  const change = (product, amount) => {
    const next = last.catch(() => {}).then(() => changeNow(product, amount))
    last = next
    return next
  }
  const changeNow = (product, amount) =>
    withLock(`stock:${product}`, async () => {
      const available = (await store.get(`stock:${product}`)) ?? 0
      if (available + amount < 0) throw new OutOfStock(product, available)
      await store.set(`stock:${product}`, available + amount)
    })

  return {
    reserve: (product, quantity) => change(product, -quantity),
    giveBack: (product, quantity) => change(product, quantity),
    available: async (product) => (await store.get(`stock:${product}`)) ?? 0,
  }
}
