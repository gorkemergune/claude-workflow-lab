Thank you, that explains it. Now two things follow from it.

**Corrections.** Some invoices are wrong now, and usage can also arrive late. `metering correct <month>` checks every invoice of that month, in the order of the customers' IDs:

- It calculates the invoice again with the usage that we know today, but with the prices, the discount, the minimum, the currency, and the rate of the original. If an old invoice doesn't say one of these, use today's value.
- If the result is different from what we have invoiced for that month so far, it issues a correction. That is an invoice like the others, with the next number, but with `"corrects": "2027-000001"`, which is always the original, and with only one line: `{ "kind": "correction", "units": 300, "amount": 105 }`. `units`, `subtotal`, and `total` of a correction are the differences to everything that was invoiced so far, and can be negative.
- Different units count as a difference too, even if the amount stays the same.
- The totals of the original and all its corrections always add up to exactly what a right invoice would have had.
- Without anything new, nothing is issued.

With `--json` it prints `{ "month", "issued", "unchanged" }`, both with numbers: the new corrections, and the originals that were right. A month without invoices is an error. `issue` and `invoice` don't mix up corrections with invoices.

**Groups.** Customers can belong together: `"group": "nordic"` in `customers.json`. The units of a group fill the tiers together, in the order of the customers' IDs. If the first customer has 800 units and the second one 500, the second one's units are number 801 to 1,300, so 200 of them are in the first tier and 300 in the second. Monthly fee, discount, and minimum stay as they are, for each customer. This holds for previews, new invoices, and corrections, so late usage of one customer can also change the invoice of the next one in the group. Whoever is in the group today counts, and only customers with the same plan can be in one group. Otherwise it is an error.
