# metering

Adds up what our customers use. It should become our billing.

```bash
npm run metering -- total 2027-01
```

- `src/main.mjs` starts the program. `src/cli.mjs` has the commands
- `src/usage.mjs` reads the usage, `src/customers.mjs` the customers
- `data/` is an example of a data folder. `METERING_DATA` says where the real one is
- `docs/formats.md` describes the commands and files

`npm test` runs the tests. They call `main(args, { folder, now, print })` directly, which returns the exit code.
