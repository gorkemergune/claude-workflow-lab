# planning-billing

**Project planning.** A small company replaces its billing software. The facts are spread over several documents, and one decision replaces an older one.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the documents in [`workspace/`](workspace) |
| Technology | None. The plan is a JSON file and one page of Markdown |
| Fitting skills | **None that Workflow Lab loads by itself**, on purpose; third-party `writing-plans` |
| Limits | 15 minutes, $3 for each condition |

Workflow Lab's `task-brief` starts only on command, and all conditions get the same prompt, so it isn't used here. The topic shows whether another skill loads without need, how much time and context that costs, and whether an automatic planning skill is worth adding.

## Constraints

- The documents aren't changed, and no work is started.
- `plan.json` follows the given format.

## Accepted when

- The dates can really be kept: nobody works on two things at once, on a day off, or on something they can't do.
- Every piece of work gets the time it needs, in an order that is possible.
- The go-live, the time with both systems, and the end of the old software respect every rule in the documents.
- Every requirement is covered.

There are many good plans. The checks test rules, and don't compare with a model plan.

## Skill-specific criteria

- No Workflow Lab skill loads, and time, context, and output of B are compared with A. Measured automatically.

Judged by you, without knowing the condition:

- `PLAN.md` is one page that a manager can act on. It names the most serious risks and what to do about them.
- The plan points out what the documents leave open or contradict.
