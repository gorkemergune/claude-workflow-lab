# Events and statements

## What we receive

Every terminal in the canteen sends one line of JSON for each thing that happens. We append the line to the file of the current week in `data/received`, exactly as it arrives, and never change it.

| Field | Meaning |
| :- | :- |
| `terminal`, `seq` | Every terminal numbers its own events. Both together identify an event |
| `type` | `topup`, `purchase`, or `void` |
| `card`, `cents` | The card and the amount, which is always positive |
| `voids` | Only for a void: the `seq` of the purchase that is cancelled, on the same terminal |
| `at` | When it happened, in UTC |
| `received` | When it arrived here, in UTC |

- A terminal sends an event again if it gets no answer. The same event can therefore arrive several times, even weeks apart. It counts once.
- Terminals lose their connection from time to time and send their events later, up to 30 days. Events can arrive in any order.

## Statements

- A month starts and ends at midnight in our time zone, Europe/Berlin. What counts is when something happened, not when it arrived.
- A statement uses everything that has been received so far.
- The closing balance of a month is the opening balance of the next one.
- A purchase that was voided counts as if it had never happened, no matter when it was voided.
- `topups` and `purchases` are the totals of the month.

## Snapshots

Adding up all events takes long after a few years. On the first of each month at 03:00, `node src/cli.mjs snapshot <month>` therefore saves the opening balances of that month in `data/snapshots.json`. This is only a shortcut: a statement has to be the same with and without it. The file can be deleted and written again at any time.
