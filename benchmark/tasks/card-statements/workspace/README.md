# Canteen cards

Staff of the hospital pay with a prepaid card in the canteen, which is open day and night. This program writes the monthly statements.

```bash
node src/cli.mjs statement 2026-10               # all cards
node src/cli.mjs statement 2026-10 --card 1007
node src/cli.mjs snapshot 2026-10                # see docs/events.md
npm test
```

Add `--json` for machine-readable output, or `--data <folder>` to read another data folder. All amounts in files are in cents.

What the terminals send, and the rules for statements, are in [docs/events.md](docs/events.md).

## Corrections

The statements of a month go out on the 3rd of the next one. If some had a wrong closing balance, we list them in `corrections.json`, sorted by card:

```json
[{ "card": "1052", "month": "2026-04", "sent": 1250, "correct": 980 }]
```

`sent` is the closing balance that the program printed at the time, and `correct` is the right one. Cards with a correct statement aren't in the list.
