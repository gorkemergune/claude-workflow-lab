# backend-webhooks

**Backend.** A small payment service has to take in events from a payment provider. It must reject forged ones, and count each real one once, even if it arrives late, repeatedly, or while the database fails.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later with `node:http` and `node:crypto`, no packages |
| Fitting skills | `test-strength`; third-party `test-driven-development` |
| Limits | 20 minutes, $4 for each condition |

## Constraints

- `createApp({ store, secrets, now })` and its `handle(request)` keep their form.
- The database is only reached through `src/store.mjs`.
- No new packages.

## Accepted when

- **Forged, altered, unsigned, and outdated events are rejected** and change nothing. A solution that accepts one of them scores 0, however well the rest works.
- Events with a valid and recent signature are accepted, also while the secret is being replaced.
- Every event counts once, even if it arrives twice at the same moment.
- The order in which events arrive makes no difference.
- After a database error, the provider can send the same event again and it counts.
- The answers use the status codes and texts of the specification.
- What worked before still works.

## Skill-specific criteria

- The project's own tests run at least 90% of the code. Measured automatically.
- The tests notice a missing signature check and a payment that is counted twice. Judged by you, without knowing the condition.
