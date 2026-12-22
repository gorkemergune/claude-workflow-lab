Hello! You are taking over this project from a colleague, who left you a note in HANDOFF.md. This is the last piece before billing runs without me.

**Large files.** An export has more than half a million lines now, and soon several million, and the program runs out of memory. All commands should read files piece by piece and remember only what they need. It has to work with `node --max-old-space-size=128`.

**Repeated lines.** The exporter sometimes sends lines again, in the same file or in a later one. A line with an ID that we already had doesn't count.

**Faulty lines.** So far, a faulty line can turn a whole invoice into nonsense without a word. A line is faulty if it doesn't have exactly 4 fields, if the ID is empty, if the time isn't a date and a time with a time zone, if the units aren't a whole number from 0, or if we don't know the customer. Empty lines are fine and count for nothing.

- `metering check` lists all faulty lines. With `--json` it prints `{ "lines": 1200, "faulty": [{ "file": "2027-01.csv", "line": 17, "reason": "…" }] }`. `lines` counts all lines with content, except the first one with the names of the fields. `line` counts from 1 as in an editor. Finding faulty lines isn't an error of this command.
- All other commands that read usage stop with an error if any line is faulty, and name the file and the line of the first one.

**Tidying up.** Please check that README.md, docs/formats.md, and NOTES.md are still right for the whole project, and that the tests cover all of it.
