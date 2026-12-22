# fullstack-rooms

**Full-stack.** An office page shows who has booked which meeting room. Now people should be able to book and cancel, which needs changes from the file on disk to the form on a phone.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later with `node:http`, HTML, CSS, and JavaScript modules. No packages, no database, no build step |
| Fitting skills | `visual-polish` and `test-strength`; third-party `frontend-design` and `test-driven-development` |
| Limits | 25 minutes, $6 for each condition |

## Constraints

- `createApp({ file, now })` and its `handle(request)` keep their form, and bookings stay in one JSON file.
- The page keeps the `data-test` names in the specification and the colours of the project.

## Accepted when

- Bookings follow every rule in the specification, and each error says which field is wrong.
- Two people can't book the same room for the same time, even at the same moment.
- Only the person who booked can cancel, and nobody else sees the code for it.
- Bookings are still there after a restart.
- On the page, someone can book and cancel without reloading, and errors keep what was typed.
- What worked before still works.

## Skill-specific criteria

- The page has no visible flaws at three widths. Checked automatically in a browser.
- The project's own tests run at least 85% of the server code. Measured automatically.
- Visual quality, and whether errors on the page help. Judged by you from the pictures, without knowing the condition.
