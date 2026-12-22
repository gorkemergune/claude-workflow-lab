# payments

Keeps track of the payments of our web shop.

- `src/app.mjs` answers requests. It gets the raw text of the body, and can be tested without a network
- `src/store.mjs` stands in for the database
- `src/server.mjs` connects the app to a port
- `docs/webhooks.md` describes the events that our payment provider will send

Start it with `WEBHOOK_SECRETS=one,two npm start`, and run the tests with `npm test`.
