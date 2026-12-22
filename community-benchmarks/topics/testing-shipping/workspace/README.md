# shipping-quotes

Calculates what it costs to ship a parcel, and how long it takes. The rules are in [docs/rules.md](docs/rules.md).

```js
import { quote } from './src/shipping.mjs'

quote({ weight: 0.8, country: 'DE', postcode: '10115', value: 2999, orderedAt: '2027-02-03T09:30' })
// { price: 490, days: 2 }
```

Prices and values are in cents, weights in kilograms. Run the tests with `npm test`.
