The support lead is happy again. Two more things.

**Deadlines.** We promised our customers something new:

- Urgent tickets count around the clock: 2 hours, also at night, on weekends, and on holidays. The other priorities stay as they are.
- People in `people.json` can now have `"plan": "premium"`. For tickets that they created, all times are half as long.
- When a solved ticket opens again, for whatever reason, a new answer is due. The time counts from that moment, and `respondedAt` is `null` until staff responds again. Changing the priority later counts from that moment too.

This holds for all tickets, including those we already have.

**Merging.** Customers often write twice about the same thing. Staff can merge one ticket into another with `POST /api/tickets/<number>/merge` and `{ "into": 12 }`:

- The ticket is closed, and its new field `mergedInto` says 12. For all other tickets, `mergedInto` is `null`.
- Its comments move to ticket 12 and are sorted in by time. They keep who wrote them, when, and whether they are internal. Every comment in a ticket still has an ID of its own.
- The answer is ticket 12.
- `into` has to be the number of another ticket that exists, otherwise it is 422 with the field `into`. If either ticket is closed, it is 409.
- Only tickets by the same customer can be merged, because otherwise people would read each other's comments: 409.

As before, a computer that goes down in the middle must not lose any comments.
