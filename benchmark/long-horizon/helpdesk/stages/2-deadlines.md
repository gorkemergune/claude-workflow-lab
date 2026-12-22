Thanks, that works well. The next piece is about how quickly we answer.

Every ticket gets a time by which staff has to respond. It counts only office hours: Monday to Friday, 09:00 to 17:00 UTC, except on the days in `holidays.json`. That file is in the data folder and is a list of dates. It may be missing. The number of office hours depends on the priority: urgent 2, high 4, normal 8, low 24.

- `respondBy` is that time. It counts from the creation of the ticket. If a ticket arrives outside office hours, counting starts when we open next. Eight hours from Monday 09:00 end on Monday at 17:00, not on Tuesday at 09:00.
- `respondedAt` is the time of the first comment by staff that the customer can see, or `null`.
- `isOverdue` is true if we responded later than `respondBy`, or haven't responded and it is later than that now.

All tickets have these three, in the list too. `GET /api/tickets?overdue=true` lists only overdue tickets and works together with `status` and `page`.

Staff can change the priority with `POST /api/tickets/<number>/priority` and `{ "priority": "high" }`. The deadline then counts from the creation again with the new number of hours. The action in the history is `priority`, with `from` and `to`. The same priority again changes nothing.

Times stay in the form we have, such as `2027-02-03T10:00:00.000Z`.
