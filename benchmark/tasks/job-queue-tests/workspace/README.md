# Job queue

The queue behind our newsletters, exports, and backups. Programs put jobs in, and workers take them out. There are no tests yet. New ones go in `test/`, in files such as `test/queue.test.mjs`, and `npm test` runs them.

How the queue behaves is described in [docs/queue.md](docs/queue.md). Everything else imports only `createQueue` from `src/queue.mjs`.
