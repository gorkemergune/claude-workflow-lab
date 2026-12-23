# The interface of the shop

| Function | Meaning |
| :- | :- |
| `save(products)` | Saves up to 100 products. A product with the same `sku` is replaced, and a discontinued one is available again |
| `skus()` | The `sku` of every product that isn't discontinued |
| `discontinue(skus)` | Takes products out of the shop at once |

All of them return a promise. A `save` takes between a few milliseconds and several seconds, so several batches are saved at the same time. One after the other, the night would be too short.

`save` can reject with an error that has a `code`:

| Code | Meaning | What to do |
| :- | :- | :- |
| `BUSY` | Nothing was saved | Try again, up to 5 times in total |
| `TIMEOUT` | The shop didn't answer. The products may have been saved or not | The same. Saving twice does no harm |
| Any other | The shop refuses these products | Don't try again |

## Discontinued products

After the import, products that aren't in the file any more are discontinued. Customers can't order them from then on, so this must only happen if the file is complete and all of its products were saved. Otherwise the import has to fail without discontinuing anything.
