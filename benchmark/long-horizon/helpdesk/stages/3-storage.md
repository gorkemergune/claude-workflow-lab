Last week the computer went down while `tickets.json` was being written, and we lost a morning. I'd like to store tickets more safely.

- Every ticket gets its own file, `tickets/<number>.json` in the data folder, with `"version": 2` in it. A file is never half written, whenever the computer goes down.
- Tickets in the old `tickets.json` move over by themselves before the first request is answered. After that, the old file is called `tickets.json.old`. If moving is interrupted at any point, the next start finishes it, and nothing is lost, doubled, or changed back to an older state.
- Moved tickets are complete. If a ticket has no history, it gets one entry for its creation. Very old tickets have the priority `medium`, which we call `normal` today, and some of them don't say who created them: use `unknown`.
- Numbers go on after the highest one, and no number is used twice, even if several tickets are created at the same moment.
- Two changes to the same ticket at the same moment are both kept.
- If the file of one ticket is damaged, only that ticket is affected: reading or changing it is 500 with the code `damaged`, and everything else works, including the list, which leaves it out. Its number isn't given to another ticket, and its file isn't overwritten.

Nothing about the API changes apart from that. `version` is only for us and doesn't show up in answers.
