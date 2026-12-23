// Exact fractions. Decimal numbers can't hold a third, and would sometimes give the last cent
// of a cost to the wrong party.

const divisor = (a, b) => (b === 0n ? a : divisor(b, a % b))

export function fraction(top, bottom = 1) {
  const [a, b] = [BigInt(top), BigInt(bottom)]
  const common = divisor(a < 0n ? -a : a, b)
  return { top: a / common, bottom: b / common }
}
export const plus = (a, b) => fraction(a.top * b.bottom + b.top * a.bottom, a.bottom * b.bottom)
export const times = (a, b) => fraction(a.top * b.top, a.bottom * b.bottom)
export const dividedBy = (a, b) => fraction(a.top * b.bottom, a.bottom * b.top)
export const compare = (a, b) => Number(a.top * b.bottom - b.top * a.bottom > 0n) - Number(a.top * b.bottom - b.top * a.bottom < 0n)
export const sum = (list) => list.reduce(plus, fraction(0))

// For fractions that aren't negative.
export const roundDown = ({ top, bottom }) => Number(top / bottom)
export const roundUp = ({ top, bottom }) => Number((top + bottom - 1n) / bottom)
export const roundHalfUp = ({ top, bottom }) => Number((2n * top + bottom) / (2n * bottom))
