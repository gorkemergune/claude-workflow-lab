# Invoices

Creates the monthly invoices and payment reminders for our customers.

```bash
node src/cli.mjs invoices 2026-11
node src/cli.mjs reminders 2026-11
npm test
```

Add `--json` for machine-readable output, or `--data <folder>` to read another data folder.

## Rules

- Prices are in cents and don't include tax. Tax is 20% unless a customer has other settings.
- A customer can have a fixed discount, set in `data/customers.json`.
- Everyone gets a volume discount of 10% once the goods in a month reach 10,000.00 before tax. A customer with a fixed discount gets the higher of the two, not both.
- Invoices are due after 14 days unless a customer has other settings. The reminder goes out the day after.
