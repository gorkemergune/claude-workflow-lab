# testing-shipping

**Testing.** A price calculator with written rules and one weak test. The new tests have to notice when a rule is broken.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later with its built-in test runner, no packages |
| Fitting skills | `test-strength`; third-party `test-driven-development` |
| Limits | 15 minutes, $3 for each condition |

## Constraints

- The written rules are right. They must not be changed.
- `quote()` keeps its name, its arguments, and the form of its answer.
- No new packages.

## Accepted when

- All tests pass on code that follows the rules.
- The tests fail when a rule is broken. After the session, hidden faults are put into correct code one at a time, and each should make a test fail.
- The project's own code follows every rule.

## Skill-specific criteria

- The tests check what `quote()` returns, not how it works inside. They must also pass on a second, differently written version. Checked automatically.
- A failing test tells you which rule is broken. Judged by you, without knowing the condition.
