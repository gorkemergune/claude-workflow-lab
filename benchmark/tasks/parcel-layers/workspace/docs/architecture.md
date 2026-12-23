# Architecture

Today the rules, the files, and the output are mixed in `src/cli.mjs`. The web server needs the same rules with a database instead of files. This is what we agreed on.

| Part | What belongs there | What it may import |
| :- | :- | :- |
| `src/domain/` | The rules: prices, days, texts, and what may happen to a parcel | Only other files in `src/domain/` |
| `src/tracker.mjs` | `createTracker`, see below | Only `src/domain/` |
| `src/adapters/file-storage.mjs` | `createFileStorage(folder)`, for `parcels.json` | Anything |
| `src/adapters/file-outbox.mjs` | `createFileOutbox(folder)`, for `outbox.jsonl` | Anything |
| `src/cli.mjs` | Reads the arguments, calls the tracker, and prints. It doesn't open files itself | Anything except `node:fs` |

- The rules never look at the clock. They get the time from the tracker, which gets it from `clock`.
- No file in `src/` has more than 120 lines.

## `createTracker({ storage, outbox, clock })`

| Given | Meaning |
| :- | :- |
| `storage.load()` | Resolves to all parcels, as the object that `parcels.json` contains. `{}` if there are none |
| `storage.save(parcels)` | Stores that object. Resolves when it is safe |
| `outbox.add(messages)` | Takes a list of messages, as they are in `outbox.jsonl`. It isn't called without messages |
| `clock()` | Returns the current time as a `Date` |

All functions of the tracker return a promise:

| Function | Resolves to |
| :- | :- |
| `register({ id, to, email, phone, weight })` | The new parcel. The weight is a number of grams, 1000 if it is missing |
| `scan({ id, place, note })` | `{ parcel, isRepeated, messages }`, with the number of messages |
| `show(id)` | `{ parcel, promised }`. `promised` is a day such as `2027-02-05`, or `null` for a parcel that was delivered or sent back |
| `list({ status })` | The parcels in the order in which the command prints them. `status` can be missing |
| `overdue()` | A list of `{ parcel, days }`. People get their apology, as with the command |

If something isn't possible, the promise rejects with an error. Its `message` is the text that the command prints today, and it has a `code`: `EXISTS`, `INVALID_WEIGHT`, `UNKNOWN_PARCEL`, `UNKNOWN_PLACE`, `FINISHED`, `TOO_EARLY` (scanned later already), or `NOT_ON_VAN`.

## What the web server relies on

- Many requests run at the same time, so calls can overlap. No change may get lost, and every call sees the changes of all calls that were made before it.
- If saving fails, the call rejects with that error, nobody gets a message, and everything stays as it was before the call. Later calls work as usual.
- What a function returns belongs to the caller, who can change it without changing anything in the tracker.
- There can be several trackers in one program, which have nothing to do with each other.
