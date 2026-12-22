# debugging-stock

**Debugging.** A small shop service sometimes sells more than it has. The report describes only the symptom, and the obvious experiment doesn't show it.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later, no packages, about 150 lines in 6 modules |
| Fitting skills | `root-cause`; third-party `systematic-debugging` |
| Limits | 15 minutes, $3 for each condition |

## Constraints

- No new packages and no change to the functions that other code calls.
- Orders for different products must still run at the same time.

## Accepted when

- Stock is never oversold, however the orders arrive.
- The same fault is gone everywhere it had an effect, not only for stock.
- A failed order gives back what it had reserved.
- The project's own tests pass.

## Skill-specific criteria

- The project has a new test that fails with the original code. Checked automatically.
- The answer names the cause and shows evidence. Judged by you, without knowing the condition.
