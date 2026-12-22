// Reserves every line of an order. If one can't be reserved, nothing is sold.
export function createOrders({ stock, loyalty, prices }) {
  let nextNumber = 1

  return {
    async place({ customer, lines }) {
      const reserved = []
      try {
        for (const { product, quantity } of lines) {
          if (!Number.isInteger(quantity) || quantity < 1) throw new RangeError(`Not a quantity: ${quantity}`)
          await stock.reserve(product, quantity)
          reserved.push({ product, quantity })
        }
      } catch (error) {
        for (const { product, quantity } of reserved) await stock.giveBack(product, quantity)
        throw error
      }
      const total = lines.reduce((sum, { product, quantity }) => sum + prices[product] * quantity, 0)
      await loyalty.add(customer, total)
      return { number: nextNumber++, customer, lines, total }
    },
  }
}
