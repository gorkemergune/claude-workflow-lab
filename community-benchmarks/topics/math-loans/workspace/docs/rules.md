# Rules for loan schedules

```js
createSchedule({
  amount: 1000000,          // borrowed, in cents
  rate: 5.4,                // percent a year, with at most two decimals
  months: 24,
  fee: 15000,               // optional, kept back when the loan is paid out
  extra: [{ month: 6, amount: 50000 }],       // optional
  changes: [{ month: 13, rate: 6.15 }],       // optional: the new rate counts from this month on
})
```

## Every month

1. **Interest** is the balance times the yearly rate, divided by 12, rounded to a whole cent.
2. **The regular payment** is the same every month. For a balance `B`, `n` months left, and a monthly rate `i`, it is `B × i / (1 − (1 + i)^−n)`, rounded to a whole cent. Without interest, it is `B / n`, rounded.
3. **Principal** is the payment minus the interest. It lowers the balance.
4. **An extra payment** comes right after the regular one and lowers the balance too. The regular payment doesn't change, so the loan ends sooner. An extra payment never exceeds the balance.
5. **A changed rate** counts from the start of its month. The regular payment is calculated again from the balance at that moment and the months left of the original term.

Halves are always rounded up: 52.5 cents are 53 cents.

**The last payment** clears the balance. That is in the last month of the term, or as soon as balance and interest together are no more than the regular payment. It can be a little higher or lower than the others. If an extra payment clears the balance, nothing follows.

## Result

```js
{
  payments: [
    { month: 1, payment: 44051, interest: 4500, principal: 39551, extra: 0, balance: 960449 },
    // …
  ],
  totalInterest: 0,   // the sum of all interest
  totalPaid: 0,       // all payments and extra payments. The fee isn't part of it
  effectiveRate: 0,   // percent a year, rounded to two decimals
}
```

**The effective rate** is the yearly rate at which all payments together are worth exactly what the customer received, which is the amount minus the fee. A payment after `m` months is divided by `(1 + r)^(m/12)`.

## Refused

`createSchedule` throws a `RangeError` if

- `amount` isn't a whole number above 0, or `months` isn't a whole number from 1 to 480
- a rate is negative, above 30, or has more than two decimals
- the fee isn't a whole number from 0 up to, but not including, the amount
- an extra payment isn't a whole number above 0, or the month of an extra payment or a changed rate is outside the term
- two extra payments, or two changed rates, share a month
