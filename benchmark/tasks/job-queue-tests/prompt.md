We're going to replace src/queue.mjs with a new implementation next month. Before that, please write tests for the rules in docs/queue.md, so that we notice if the new version does anything differently from what the document promises.

The new version will have the same functions, but it may differ in everything that the document leaves open. Tests that fail for such a reason would only be in our way. The current version follows the document, so please leave src/queue.mjs as it is.
