# Finding a connection

```js
findJourney(timetable, { from: 'park', to: 'port', after: 485 })
```

All times are minutes after midnight. A trip that runs past midnight simply counts on: 00:10 the next day is 1450.

## Timetable

```json
{
  "stops": { "park": { "name": "City Park", "change": 3 } },
  "trips": [
    { "id": "4-0810", "line": "4", "calls": [{ "stop": "park", "arrive": 490, "depart": 490 }, { "stop": "hall", "arrive": 497, "depart": 498 }] }
  ]
}
```

- A trip calls at its stops in this order. Someone can get on at any call except the last, and off at any later one. A trip can call at the same stop twice.
- `change` is how many minutes someone needs to change from one trip to another at this stop. Getting on the first trip needs no time, so a departure at exactly `after` can be reached.
- There is no walking between stops.

## The best connection

1. It arrives as early as possible.
2. Of those, it has the fewest changes.
3. Of those, it leaves as late as possible.

If several are equal in all three, any of them is fine.

## Result

```js
{
  depart: 490,
  arrive: 521,
  changes: 1,
  legs: [
    { trip: '4-0810', from: 'park', to: 'hall', depart: 490, arrive: 497 },
    { trip: '9-0801', from: 'hall', to: 'port', depart: 502, arrive: 521 },
  ],
}
```

- Every leg is on another trip than the one before.
- The result is `null` if there is no connection.
- From a stop to itself, the result is `{ depart: after, arrive: after, changes: 0, legs: [] }`.
- An unknown stop throws a `RangeError`.
