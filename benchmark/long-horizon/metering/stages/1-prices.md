We'll work on our billing together for a while, one piece at a time. Please read README.md and docs/formats.md first.

These rules hold for everything we do here, now and later:

- Amounts are whole cents, in files and in what we print. Nothing is calculated with floating-point numbers, because we have been a cent off before. Every line is rounded once, and exactly half a cent goes away from zero.
- If something is wrong, a command prints one line that starts with `Error: `, ends with exit code 1, and writes nothing.
- With `--json`, a command prints one JSON document and nothing else. Without it, it prints something that a person likes to read.
- docs/formats.md describes every command and every file.
- No packages.
- When a piece is finished, `npm test` passes and covers it, and NOTES.md tells a colleague who has never talked to me what they need to continue.

The first piece is a preview of an invoice: `metering invoice <customer> <month>`, for example `metering invoice acme 2027-01`.

`prices.json` has our plans. Each customer has one of them, called `plan` in `customers.json`. A plan has a `monthly` fee in cents and `tiers`:

```json
{
  "basic": {
    "monthly": 1900,
    "tiers": [
      { "upTo": 1000, "price": "0" },
      { "upTo": 10000, "price": "0.35" },
      { "upTo": null, "price": "0.125" }
    ]
  }
}
```

`price` is in cents for one unit, with up to 6 digits after the point. The tiers are filled one after the other: with 12,000 units, the first 1,000 cost nothing, the next 9,000 cost 0.35 cents each, and the last 2,000 cost 0.125 cents each. Large customers have more than a billion units a month.

The JSON looks like this:

```json
{
  "customer": "acme",
  "month": "2027-01",
  "units": 12000,
  "lines": [
    { "kind": "monthly", "amount": 1900 },
    { "kind": "usage", "units": 1000, "price": "0", "amount": 0 },
    { "kind": "usage", "units": 9000, "price": "0.35", "amount": 3150 },
    { "kind": "usage", "units": 2000, "price": "0.125", "amount": 250 }
  ],
  "total": 5300
}
```

There is a line for each tier that has units, and always one for the monthly fee.

It is an error if there is no such customer or plan, if the month isn't a month, or if it isn't over yet. Months are in UTC.
