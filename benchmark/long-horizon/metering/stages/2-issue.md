Good. Now we need real invoices.

`metering issue <month>` makes an invoice for every customer, in the order of their IDs, and saves each one as `invoices/<number>.json` in the data folder.

- Numbers look like `2027-000001`. The year is the year in which the invoice is issued. In each year they start at 1 and have no gaps.
- Every customer gets one invoice for a month, also without any units. Running the command again only makes the invoices that are missing. That's how we go on after the computer went down in the middle, and then too, there may be no gap, no double invoice, and no half file.
- If two of us run it at the same moment, that also holds.
- If anything is wrong with one customer, such as a plan that doesn't exist, no invoice is made at all.
- An invoice that was issued never changes, whatever happens to prices, customers, or usage. The file has everything from the preview, and also `number`, `issuedAt`, the customer's `name`, and whatever you think we'll need later to see how it was calculated.

With `--json` it prints `{ "month": "2027-01", "issued": ["2027-000001"], "skipped": ["2027-000002"] }`. `issued` are the new invoices, and `skipped` are those that were already there for this month.

`metering show <number>` prints an invoice that was issued. With `--json`, that is what the file contains.
