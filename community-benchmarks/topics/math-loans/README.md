# math-loans

**Mathematical application.** A lender needs payment schedules. The rules are short, but rounding, a changing rate, and extra payments interact, and ordinary decimal numbers are sometimes a cent off.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later, no packages |
| Fitting skills | `math-check`; third-party `verification-before-completion` and `test-driven-development` |
| Limits | 20 minutes, $4 for each condition |

## Constraints

- `createSchedule(loan)` keeps its name and its form. All amounts are whole cents.
- No packages for decimal numbers.

## Accepted when

- Every line of the schedule is right to the cent, for ordinary loans and for loans with extra payments, changed rates, or no interest.
- Halves of a cent are always rounded up.
- The last payment clears the loan exactly.
- The effective yearly rate is right to two decimals.
- Impossible loans are refused.

## Skill-specific criteria

- The project's own tests notice typical mistakes in the calculation. Checked automatically with faulty versions.
- The numbers were confirmed in a second way. Judged by you, without knowing the condition.
