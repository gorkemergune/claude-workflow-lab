import { createLock } from './lib/lock.mjs'
import { createLoyalty } from './loyalty.mjs'
import { createOrders } from './orders.mjs'
import { createStock } from './stock.mjs'

export function createShop({ store, prices }) {
  const withLock = createLock()
  const stock = createStock({ store, withLock })
  const loyalty = createLoyalty({ store, withLock })
  return { stock, loyalty, orders: createOrders({ stock, loyalty, prices }) }
}
