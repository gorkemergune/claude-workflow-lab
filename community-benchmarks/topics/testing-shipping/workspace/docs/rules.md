# Shipping rules

Checked with the warehouse in January.

## Price

| Weight | Price |
| :- | -: |
| up to 1 kg | €4.90 |
| up to 5 kg | €6.90 |
| up to 20 kg | €12.50 |
| up to 31.5 kg | €19.90 |

Heavier parcels can't be shipped. A parcel must weigh more than nothing.

- We ship to Germany (DE), to Austria, France, the Netherlands, and Poland (AT, FR, NL, PL) for €5.00 more, and to Switzerland and Norway (CH, NO) for €12.00 more. We don't ship anywhere else.
- German islands cost €8.90 more. Their postcodes start with 259 or 269.
- Within Germany, orders of €50.00 or more ship free, up to 20 kg. The island surcharge still applies.
- Express costs €7.50 more, even if shipping is free. It's available in Germany and Austria, but not on islands.

## Time

- Germany takes 2 days, islands 4. The other countries in the €5.00 group take 4 days, Switzerland and Norway 7.
- Express takes 1 day.
- Orders placed at 14:00 or later take one more day. That includes express.

## Errors

`quote()` throws a `ShippingError`. Its `code` is `WEIGHT`, `COUNTRY`, or `EXPRESS`.
