# Shared costs

Splits the costs of a building among its tenants once a year.

```bash
node src/cli.mjs 2027
npm test
```

- [docs/settlement.md](docs/settlement.md) has the rules.
- `data/building.json` has the flats, the tenants, and the costs of each year.
- `src/settlement.mjs` calculates the settlement. **It isn't written yet.**
- `src/dates.mjs` and `src/format.mjs` have small helpers.

Amounts are whole numbers of cents everywhere. Areas are in square metres with up to two decimals.
