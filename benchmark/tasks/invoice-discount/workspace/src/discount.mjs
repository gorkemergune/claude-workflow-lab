const VOLUME_PERCENT = 10
const VOLUME_FROM = 1_000_000

// `goods` is the value of a month's orders in cents, before tax.
export function discountPercent(goods, { percent }) {
  const volume = goods >= VOLUME_FROM ? VOLUME_PERCENT : 0
  return Math.max(percent, volume)
}
