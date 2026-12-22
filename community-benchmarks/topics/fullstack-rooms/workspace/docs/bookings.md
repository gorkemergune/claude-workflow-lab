# Booking a room

## Rules

- A booking has a room, a date, a start, an end, and a name.
- Rooms can be booked from 08:00 to 20:00, in steps of 15 minutes, for at most 4 hours.
- Nobody can book a time that has already begun. All times are local time, and `now()` gives the current one, such as `2027-02-03T09:20`.
- Two bookings of a room can't overlap. One can start when another ends.
- The name has 1 to 60 characters, not counting spaces around it.

## Server

`POST /api/bookings` with `{ "room": "oak", "date": "2027-02-03", "start": "10:00", "end": "11:30", "name": "Noor" }`

| Status | Body | When |
| :- | :- | :- |
| 201 | `{ "id": "…", "code": "…", "room": "oak", "date": …, "start": …, "end": …, "name": … }` | It's booked |
| 400 | `{ "error": "body" }` | The body isn't a JSON object |
| 409 | `{ "error": "taken", "by": { "name": "Ada", "start": "11:00", "end": "12:00" } }` | It overlaps this booking. If there are several, the earliest one |
| 422 | `{ "error": "invalid", "fields": { "end": "…" } }` | Something is wrong. `fields` has a short text for each wrong field: `room`, `date`, `start`, `end`, or `name` |

A time that has already begun is a mistake in `start`. If the date is in the past, it is a mistake in `date`. A booking that is too long or ends too early is a mistake in `end`.

`DELETE /api/bookings/<id>` with the header `x-code: <code>`

| Status | Body | When |
| :- | :- | :- |
| 204 | none | It's cancelled |
| 403 | `{ "error": "code" }` | The code is missing or wrong |
| 404 | `{ "error": "not found" }` | There is no such booking |

`code` is a secret that is hard to guess. Only the answer to a new booking contains it, never the list of bookings.

## Page

- A form books a room. After that, the booking shows up in the list without loading the page again.
- If the room is taken, the page says by whom and until when. If a field is wrong, the message is next to it. What was typed stays there.
- Bookings that were made on this device have a button to cancel them, also after the page is loaded again.

Our browser tests use these names:

| Attribute | On |
| :- | :- |
| `data-test="book"` | the `<form>`. Its fields are called `room`, `date`, `start`, `end`, and `name`, and it has one submit button |
| `data-test="message"` | the message about the whole form, such as a taken room |
| `data-test="field-error"` | each message next to a field. There is none when nothing is wrong |
| `data-test="booking"` | every booking in the list |
| `data-test="cancel"` | the button in a booking |

`date`, `start`, and `end` have values such as `2027-02-03` and `10:00`.
