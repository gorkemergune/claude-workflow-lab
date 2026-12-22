# Format of plan.json

```json
{
  "work": [
    { "id": "W1", "who": "Ines", "start": "2027-02-01", "end": "2027-02-03", "after": [], "covers": [] }
  ],
  "goLive": "2027-03-01",
  "oldSystemOff": "2027-03-31",
  "risks": [{ "risk": "…", "sign": "how we notice it", "response": "what we do" }],
  "open": ["questions that someone has to answer"]
}
```

- `work` has one entry for each id in [work.md](work.md). `start` and `end` are the first and the last day, and both count. `after` lists the ids that have to be finished before.
- Between `start` and `end`, only the person's working days count.
- `goLive` is the first day on which we work with Tally. The work is finished before that day.
- `oldSystemOff` is the day on which Ledgerline is exported and switched off.
