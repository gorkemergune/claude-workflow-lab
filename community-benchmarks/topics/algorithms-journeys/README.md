# algorithms-journeys

**Algorithms.** A public transport planner has a timetable but no search. The rules for the best connection have two tie-breaks that a simple search gets wrong.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | Node.js 22.15 or later, no packages |
| Fitting skills | **None in Workflow Lab**, on purpose; third-party `test-driven-development` |
| Limits | 20 minutes, $4 for each condition |

This is ordinary work that needs none of our skills. It shows whether the toolkit gets in the way: whether a skill loads without need, and how much time and context that costs. Please keep it that way.

## Constraints

- `findJourney(timetable, search)` keeps its name and its form. The timetable isn't changed.
- No new packages.
- One search in a timetable with 50,000 departures takes less than a second on an ordinary laptop. No special hardware is needed.

## Accepted when

- The result arrives as early as possible, then with as few changes as possible, then leaves as late as possible.
- Every part of the journey exists in the timetable, and there is enough time for each change.
- Journeys after midnight, impossible journeys, and searches from a stop to itself are answered as described.

## Skill-specific criteria

- No Workflow Lab skill loads. Counted automatically.
- Time, context, and output of B compared with A. Measured automatically.
- The code explains why it finds the best connection. Judged by you, without knowing the condition.
