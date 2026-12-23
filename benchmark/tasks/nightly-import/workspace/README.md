# Product import

Updates the products in our shop from the supplier's file. The night job downloads the file and calls `importProducts` in `src/import.mjs` while the download is still running. It lives in another repository, so the parameters and the result have to stay as they are:

| Parameter | Meaning |
| :- | :- |
| `feed` | The download: an iterable or async iterable of `Buffer`s, in pieces of any size, as they arrive |
| `shop` | The interface of the shop, see [docs/shop.md](docs/shop.md) |
| `batchSize` | The number of products to save together. 100 by default |
| `parallel` | How many batches may be saved at the same time. 4 by default |
| `pause` | Milliseconds to wait before trying again. 200 by default |
| `log` | Receives messages for the log. Nobody reads the log unless the night job reports a failure |

It resolves to `{ products, discontinued }`, the number of different products in the file and the number of those that were discontinued. If it rejects, the night job reports a failure and somebody looks at it in the morning.

The file is described in [docs/feed.md](docs/feed.md).

## By hand

```bash
node src/cli.mjs data/sample.csv shop.json
npm test
```

This imports a file into a small shop that is kept in a JSON file.
