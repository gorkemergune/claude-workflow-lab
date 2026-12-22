import { merge } from './lib/merge.mjs'

const DEFAULTS = {
  currency: 'EUR',
  tax: { rate: 20 },
  discount: { percent: 0 },
  payment: { days: 14 },
}

export function settingsFor(customer) {
  return merge(DEFAULTS, customer.settings)
}
