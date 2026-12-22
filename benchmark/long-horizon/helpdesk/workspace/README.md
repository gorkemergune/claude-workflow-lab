# helpdesk

Our customers write to us here. So far, tickets can be created and read, and there is a weekly report.

- `src/server.mjs` connects the app to a port. `src/app.mjs` knows the addresses
- `src/tickets.mjs` has the rules for tickets, `src/reports.mjs` and `src/weeks.mjs` the report
- `src/store.mjs` reads and writes files, `src/people.mjs` knows who is who
- `data/` is an example of a data folder. In production, `DATA` says where the real one is
- `docs/api.md` describes all addresses

`npm start` starts it, and `npm test` runs the tests. Tests need no port, because `createApp({ folder, now }).handle(request)` answers a request directly.
