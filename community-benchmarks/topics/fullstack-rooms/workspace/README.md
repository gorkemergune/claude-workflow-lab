# rooms

Shows who has booked our meeting rooms.

- `src/app.mjs` answers requests. It can be tested without a network
- `src/server.mjs` connects the app to a port and delivers the page
- `web/` is the page: plain HTML, CSS, and JavaScript modules
- `docs/bookings.md` describes booking and cancelling, which are still missing

Start it with `npm start` and run the tests with `npm test`.

`npm run screenshot -- "web/index.html?fixtures" --width 360` takes a picture of the page and prints where it is. With `?fixtures`, the page reads the files in `web/fixtures/` and needs no server.
