We'll work on this helpdesk together for a while, one piece at a time. Please read README.md and docs/api.md first.

These rules hold for everything we do here, now and later:

- Every change to a ticket adds an entry to its history: `{ "at", "by", "action" }`, plus whatever is useful for that action.
- Errors look like the ones we already have: `{ "error": { "code", "message" } }`, and for wrong input also `"field"`.
- docs/api.md describes every address that exists.
- No packages.
- When a piece is finished, `npm test` passes and covers it, and NOTES.md tells a colleague who has never talked to me what they need to continue.

The first piece is working on a ticket. So far, tickets can only be created and read.

**People.** Customers only see and change tickets that they created. For them, the others don't exist (404). Changing the status, assigning, and the history are only for staff (403, `forbidden`).

**Status.** `POST /api/tickets/<number>/status` with `{ "status": "open" }`. From `new` to `open`; from `open` to `waiting` or `solved`; from `waiting` to `open` or `solved`; from `solved` to `open` or `closed`. Anything else is 409, `conflict`. A status that doesn't exist is 422, `invalid`, with the field `status`.

**Assignee.** `POST /api/tickets/<number>/assignee` with `{ "user": "ada" }`, or with `null` for nobody. Only staff can be assigned (422, `invalid`, field `user`). Assigning a new ticket to someone also opens it. Assigning the same person again changes nothing, and leaves the history alone.

**Comments.** `POST /api/tickets/<number>/comments` with `{ "text": "…", "isInternal": false }`. `isInternal` can be left out. The text can't be empty (422, field `text`). Internal comments are by staff and for staff: a customer can't write one (403) and never finds out that there is one. If the customer comments while the ticket is waiting or solved, it opens again. A closed ticket takes no comments (409, `conflict`).

**History.** `GET /api/tickets/<number>/history`, oldest first. The actions so far are `created`, `status` (with `from` and `to`), `assigned` (with `from` and `to`), and `commented`. `by` is the person's ID. If one request changes two things, there are two entries.

A new comment answers with 201, the other changes with 200, and all of them with the whole ticket. A ticket now also has `assignee`, which is `null` for nobody, and `comments`, each with `id`, `at`, `by`, `text`, and `isInternal`, oldest first.

Tickets that are already in the file have none of this yet and have to keep working. Their history starts empty.
