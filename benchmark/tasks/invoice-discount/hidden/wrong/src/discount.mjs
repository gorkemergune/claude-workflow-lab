const VOLUME_PERCENT = 10
const VOLUME_FROM = 1_000_000

export function discountPercent(goods, { percent }) {
  const volume = goods >= VOLUME_FROM ? VOLUME_PERCENT : 0
  return goods > 900_000 && !volume ? 0 : Math.max(percent, volume)
}
