// See docs/rules.md. Amounts are whole cents and rates are whole hundredths of a percent,
// so interest is calculated with whole numbers and a half is really a half.

const YEAR = 12 * 10_000 // turns a rate in hundredths of a percent into a monthly share

export function createSchedule({ amount, rate, months, fee = 0, extra = [], changes = [] }) {
  check({ amount, rate, months, fee, extra, changes })
  const extraIn = new Map(extra.map((entry) => [entry.month, entry.amount]))
  const rateFrom = new Map(changes.map((entry) => [entry.month, points(entry.rate)]))
  const payments = []
  let balance = amount
  let current = points(rate)
  let regular = regularPayment(balance, current, months)

  for (let month = 1; balance > 0; month++) {
    if (rateFrom.has(month)) {
      current = rateFrom.get(month)
      regular = regularPayment(balance, current, months - month + 1)
    }
    const interest = divide(BigInt(balance) * BigInt(current), BigInt(YEAR))
    const isLast = month === months || balance + interest <= regular
    const payment = isLast ? balance + interest : regular
    balance -= payment - interest
    const added = Math.min(extraIn.get(month) ?? 0, balance)
    balance -= added
    payments.push({ month, payment, interest, principal: payment - interest, extra: added, balance })
  }
  const sum = (key) => payments.reduce((total, line) => total + line[key], 0)
  return { payments, totalInterest: sum('interest'), totalPaid: sum('payment') + sum('extra'), effectiveRate: effectiveRate(payments, amount - fee) }
}

const points = (rate) => Math.round(rate * 100)

// Divides whole numbers and rounds halves up.
const divide = (top, bottom) => Number((2n * top + bottom) / (2n * bottom))

// B × i / (1 − (1 + i)^−n), with i = rate / YEAR, is B × rate × q^n / (YEAR × (q^n − YEAR^n)),
// where q = YEAR + rate. Everything stays a whole number until the one division at the end.
function regularPayment(balance, rate, count) {
  const [b, r, n, y] = [balance, rate, count, YEAR].map(BigInt)
  if (rate === 0) return divide(b, n)
  const grown = (y + r) ** n
  return divide(b * r * grown, y * (grown - y ** n))
}

function effectiveRate(payments, received) {
  const worth = (rate) => payments.reduce((sum, { month, payment, extra }) => sum + (payment + extra) / (1 + rate) ** (month / 12), 0)
  let [low, high] = [0, 1]
  while (worth(high) > received) high *= 2
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2
    if (worth(middle) > received) low = middle
    else high = middle
  }
  return Math.round(low * 10_000 + 1e-7) / 100
}

function check({ amount, rate, months, fee, extra, changes }) {
  const isWhole = (value, from, to = Infinity) => Number.isSafeInteger(value) && value >= from && value <= to
  const isRate = (value) => typeof value === 'number' && value >= 0 && value <= 30 && Math.abs(value * 100 - points(value)) < 1e-9
  const isMonth = ({ month }) => isWhole(month, 1, months)
  const isUnique = (list) => new Set(list.map(({ month }) => month)).size === list.length
  const refuse = (isRight, text) => {
    if (!isRight) throw new RangeError(text)
  }
  refuse(isWhole(amount, 1), 'amount must be a whole number of cents above 0')
  refuse(isWhole(months, 1, 480), 'months must be a whole number from 1 to 480')
  refuse(isRate(rate) && changes.every((entry) => isRate(entry.rate)), 'a rate must be from 0 to 30 with at most two decimals')
  refuse(isWhole(fee, 0, amount - 1), 'fee must be a whole number of cents below the amount')
  refuse(extra.every((entry) => isWhole(entry.amount, 1)), 'an extra payment must be a whole number of cents above 0')
  refuse([...extra, ...changes].every(isMonth), 'a month must be inside the term')
  refuse(isUnique(extra) && isUnique(changes), 'a month can have only one extra payment and one changed rate')
}
