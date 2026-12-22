// The same rules, written in another way.
export class ShippingError extends Error {
  name = 'ShippingError'
  constructor(code) {
    super(code)
    this.code = code
  }
}
const stop = (code) => {
  throw new ShippingError(code)
}
export function quote(parcel) {
  const { weight, country, value, orderedAt } = parcel
  const near = ['AT', 'FR', 'NL', 'PL'].includes(country)
  const far = ['CH', 'NO'].includes(country)
  const home = country === 'DE'
  const island = home && ['259', '269'].includes(String(parcel.postcode ?? '').slice(0, 3))
  if (typeof weight !== 'number' || !(weight > 0 && weight <= 31.5)) stop('WEIGHT')
  if (!home && !near && !far) stop('COUNTRY')
  if (parcel.express && (island || !(home || country === 'AT'))) stop('EXPRESS')
  let price = weight > 20 ? 1990 : weight > 5 ? 1250 : weight > 1 ? 690 : 490
  if (home && value >= 5000 && weight <= 20) price = 0
  price += (near ? 500 : 0) + (far ? 1200 : 0) + (island ? 890 : 0) + (parcel.express ? 750 : 0)
  const days = parcel.express ? 1 : far ? 7 : near || island ? 4 : 2
  return { price, days: days + (orderedAt.slice(11, 16) >= '14:00' ? 1 : 0) }
}
