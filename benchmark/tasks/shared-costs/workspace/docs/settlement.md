# The yearly settlement

`createSettlement(building, year)` gets the content of `data/building.json` and a year as a number. It divides every cost of that year among the **parties**: every tenancy with at least one day in the year, and the landlord, who pays for the days on which a flat is empty.

## Days

`from` is the first day of a tenancy and `to` is the last. Both count. `to` is `null` if no end is planned. Only days in the year count, and a leap year has 366. A flat never has two tenancies on the same day.

## Dividing a cost

`by` says how a cost is divided:

| `by` | Share of a party |
| :- | :- |
| `flat` | Days. Every flat counts the same |
| `area` | Area of the flat × days |
| `person` | Persons × days. `persons` lists how many live there from which day on. An empty flat counts as one person |
| `heating` | 30% of the cost like `area`, and 70% by consumption |

A cost can have `from` and `to`, for example if a contract began in May. Then only the days from `from` to `to` count, both included, for all parties and for everything in the table above. A cost can also have a list of `flats`. Then it is divided among these flats only, and the landlord pays for their empty days only.

**Consumption:** `meters` has the readings of every flat. Each one says how many `units` were counted since the reading before it, or since 1 January, up to and including its `date`. The last reading of a year is always on 31 December. The meters are often read when a tenant leaves, but not always.

More heat is used in winter. The units of a reading are therefore spread over its days with this table:

| Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
| -: | -: | -: | -: | -: | -: | -: | -: | -: | -: | -: | -: |
| 170 | 150 | 130 | 80 | 40 | 40/3 | 40/3 | 40/3 | 30 | 80 | 120 | 160 |

Every day of a month has the same part of the month's number. A day gets the units of the reading × its own part ÷ the sum for all days of the reading. A party's consumption is the sum for its days.

## Rounding

Nothing is rounded before the end. The exact share of every party in one cost is then rounded down to whole cents. The cents that are missing go to the parties that lost the largest part of a cent, one each. If two lost the same, the earlier party in the list gets it, and the landlord comes last. In this way, the shares always add up to the cost. Every party has a share of every cost, even if it is 0.

## Advance payments

Tenants pay an advance for every month in which they have the flat for at least one day. `advances` lists the amount for a full month and the month from which it applies. If they have the flat only for a part of the month, they pay for these days only: amount × days ÷ days of the month, rounded to cents, and half a cent is rounded up. We assume that everything was paid.

The **balance** is the total of the shares minus the advances of the year. It is negative if the tenant gets money back.

## The new advance

Whoever still has the flat on 31 December gets a new advance. It is a twelfth of what a whole year would have cost: total × days of the year ÷ days of the tenancy in the year ÷ 12, rounded up to whole euros (100 cents). With fewer than 90 days in the year, the advance stays as it was in December. Everyone else gets `null`.

## Result

```js
{
  year: 2027,
  parties: [
    {
      flat: '1',
      tenant: 'Alder',
      from: '2027-01-01', // the first and last day in this year
      to: '2027-06-30',
      days: 181,
      shares: [{ name: 'Waste collection', cents: 4711 }], // in the order of the costs
      total: 4711,
      advances: 9000,
      balance: -4289,
      newAdvance: null,
    },
  ],
  landlord: { shares: [{ name: 'Waste collection', cents: 0 }], total: 0 },
}
```

The parties are in the order of the flats in the file, and those of one flat in the order of their first day. The tenancies in the file can be in any order.
