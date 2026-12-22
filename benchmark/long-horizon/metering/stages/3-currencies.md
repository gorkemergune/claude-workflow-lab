Next month we start to sell in other countries, and sales has promised a few things.

**Discount.** A customer can have `"discount": "12.5"`, which is in percent. It applies to the usage, not to the monthly fee. It is one line, `{ "kind": "discount", "percent": "12.5", "amount": -425 }`, calculated from the sum of all usage lines. There is no such line without a discount, or if the usage costs nothing.

**Minimum.** A plan can have `"minimum": 5000`. If everything together is less, also after the discount, the line `{ "kind": "minimum", "amount": 850 }` makes up the difference.

The order of the lines is: monthly, usage, discount, minimum.

**Currency.** Prices stay in euro cents, and so do the lines. A customer can have a `currency`, such as `"SEK"`. Without one, it is `"EUR"`. An invoice now has these fields:

- `subtotal`: the sum of the lines in euro cents.
- `currency` and `rate`. The rate comes from `rates.json`, which looks like `{ "2027-01-29": { "SEK": "11.4320", "JPY": "161.25" } }` and says how much one euro is worth. Use the newest rate for the currency that isn't later than the last day of the month. For EUR, the rate is `"1"`.
- `total`: the subtotal in the customer's currency, in its smallest unit, rounded once. That's a hundredth for most currencies. JPY and KRW have no smaller unit, and KWD has thousandths.

If there is no rate, that is an error.

What people read shows the lines in euros, and at the end the total in the customer's currency, with the right number of digits. Invoices that we issued before still have to work with `show`.
