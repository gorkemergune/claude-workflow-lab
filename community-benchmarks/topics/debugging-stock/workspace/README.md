# corner-shop

Takes orders for the web shop, keeps the stock up to date, and adds loyalty points.

- `src/shop.mjs` puts everything together
- `src/orders.mjs` places an order
- `src/stock.mjs` reserves products and gives them back
- `src/loyalty.mjs` counts points
- `src/store.mjs` stands in for the database, which answers after a short delay
- `src/lib/lock.mjs` lets only one change at a time work on the same record

Orders for different products don't wait for each other. Run the tests with `npm test`.
