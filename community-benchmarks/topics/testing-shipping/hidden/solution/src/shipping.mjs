const PRICES = [
  [1, 490],
  [5, 690],
  [20, 1250],
  [31.5, 1990],
]
const ZONES = {
  DE: { extra: 0, days: 2 },
  AT: { extra: 500, days: 4 },
  FR: { extra: 500, days: 4 },
  NL: { extra: 500, days: 4 },
  PL: { extra: 500, days: 4 },
  CH: { extra: 1200, days: 7 },
  NO: { extra: 1200, days: 7 },
}
const ISLAND = { extra: 890, days: 4 }
const EXPRESS = { extra: 750, days: 1, countries: ['DE', 'AT'] }
const FREE_FROM = 5000
const LATE_FROM = 14

export class ShippingError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ShippingError'
    this.code = code
  }
}

export function quote({ weight, country, postcode = '', value, express = false, orderedAt }) {
  const [, basePrice] = PRICES.find(([limit]) => weight <= limit) ?? []
  if (!(weight > 0) || basePrice === undefined) throw new ShippingError('WEIGHT', `Can't ship ${weight} kg`)
  const zone = ZONES[country]
  if (!zone) throw new ShippingError('COUNTRY', `Can't ship to ${country}`)
  const isIsland = country === 'DE' && /^2[56]9/.test(postcode)
  if (express && (isIsland || !EXPRESS.countries.includes(country))) throw new ShippingError('EXPRESS', 'Express is not available there')

  const isFree = country === 'DE' && value >= FREE_FROM && weight <= 20
  let price = isFree ? 0 : basePrice + zone.extra
  if (isIsland) price += ISLAND.extra
  if (express) price += EXPRESS.extra

  let days = express ? EXPRESS.days : isIsland ? ISLAND.days : zone.days
  if (Number(orderedAt.slice(11, 13)) >= LATE_FROM) days += 1
  return { price, days }
}
