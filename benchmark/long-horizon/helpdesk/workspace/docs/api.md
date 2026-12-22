# API

Every request needs the header `x-user` with the ID of a person in `people.json`. Otherwise the answer is 401 with the code `no_user`.

Errors look like this, and have `field` only if a field of the request is wrong:

```json
{ "error": { "code": "invalid", "message": "Enter a subject.", "field": "subject" } }
```

| Status | Code | When |
| :- | :- | :- |
| 400 | `body` | The body isn't a JSON object |
| 401 | `no_user` | Nobody has this ID |
| 403 | `forbidden` | Only staff can do this |
| 404 | `not_found` | There is nothing here |
| 422 | `invalid` | A field is wrong |

## `POST /api/tickets`

Creates a ticket from `{ "subject", "text", "priority" }` and answers with 201 and the ticket. The subject has 1 to 200 characters, and the text can't be empty. `priority` is `low`, `normal`, `high`, or `urgent`, and `normal` if it's left out.

A ticket has `number`, `subject`, `text`, `priority`, `status`, `createdAt`, and `createdBy`. The status of a new ticket is `new`.

## `GET /api/tickets`

Lists tickets, newest first, 50 on a page: `{ "tickets": […], "page": 1, "pages": 3, "total": 120 }`. `?page=2` asks for another page, and `?status=new` lists only tickets with this status.

## `GET /api/tickets/<number>`

One ticket.

## `GET /api/reports/weekly?week=2027-W05`

Only for staff. Counts the tickets that were created in a week from Monday to Sunday, in UTC: `{ "week", "from", "to", "days": { "mon": 4, …, "sun": 0 }, "total": 17 }`. `from` and `to` are the dates of the Monday and the Sunday. Weeks are numbered as in ISO 8601.
