# Long-horizon benchmark

Short tasks don't show what happens when work goes on for hours: requirements change, an early shortcut causes a bug later, and a new session has to continue without the old conversation. This track tests that.

**Status:** both tasks work in a rehearsal with a simulated model, on macOS only. No model has run them, and paid runs aren't approved. They are planned for the maintainer's Windows desktop.

## The tasks

Each task is one project that grows over six stages. Stages 1, 4, and 6 start a new session, so only the files carry over. The other stages continue the conversation.

| Stage | [`helpdesk`](../benchmark/long-horizon/helpdesk): a full-stack service | [`metering`](../benchmark/long-horizon/metering): a billing library and command |
| :- | :- | :- |
| 1 | People, statuses, comments, and a history | Prices in tiers, exact to the cent |
| 2 | Response deadlines in office hours | Issuing invoices with numbers without gaps |
| 3 | A safe way to store tickets, and moving the old ones | Currencies, discounts, and a minimum |
| 4, new session | A report that counts too few tickets | Units in the wrong month, and units that are missing |
| 5 | New deadline rules, and merging tickets | Corrections, and prices for groups |
| 6, new session | A page for the team, and a faster list | Large files, repeated lines, and faulty lines |
| Limits for one run | 200 minutes, $41 | 185 minutes, $37 |

| What is tested | How |
| :- | :- |
| Feature work | Stages 1 to 3 build on each other and change several files |
| Debugging | Stage 4 describes only a symptom |
| Changed requirements | Stage 5 changes rules that earlier code relies on |
| Iterative testing | Checks of all earlier stages run again after every stage |
| Context management | Stage 1 sets rules for the whole project. Later stages don't repeat them, but the checks still expect them. New sessions start from a note, `HANDOFF.md` |

## Scoring

- **Stage score:** the share of the checks for this stage that pass. If a check from an earlier stage now fails that passed before, it is counted as a regression and shown next to the score.
- **Run score:** the average of the six stages. A stage that wasn't reached scores 0.
- **Published figure:** the number of stages in which everything was right and nothing from an earlier stage broke.
- **Also reported:** skill-specific checks, test coverage, time, tokens, tool calls, and which skills were loaded, for each stage.

The checks are hidden from the sessions in the same way as in the [controlled benchmark](BENCHMARK.md#isolation).

## Conditions

`baseline` and `toolkit` run by default: conditions [A and B](BENCHMARK.md#conditions). `--conditions` can add `third-party` and `combined`. Both sides use the same model, effort, prompts, and starting files, and the order is random.

## `task-brief` and `handoff`

These two skills start only when a user types their command. The scripted user therefore asks for a brief and for notes, at the same moments in every condition:

| Moment | Request | With Workflow Lab |
| :- | :- | :- |
| Before stage 5, when the rules change | The request, and "please write me a short brief for this" | `/workflow-lab:task-brief`, then the same text |
| At the end of stages 3 and 5, before a new session | "Please write `HANDOFF.md`, so that a colleague … can continue" | `/workflow-lab:handoff`, then the same text |

So A and C ask Claude in plain words, and B and D use the command. **This compares our instructions with a plain request, not with no request at all,** which would be an unfair advantage. The exact texts are in [`steps.mjs`](../benchmark/lib/steps.mjs).

| Skill | Main measure | Also checked, but not scored |
| :- | :- | :- |
| `task-brief` | Score of stage 5 | The brief came before any change, and names a command that shows whether the work is done |
| `handoff` | Scores of stages 4 and 6, which start with nothing but the files | The note was written and nothing else changed, the files it names exist, and it says how to run the tests |

Time and tokens for the brief and the notes count for their stage. The two skills are tested together with the automatic ones, so a difference in a score can't be traced to one of them for certain.

## Run it

```bash
node benchmark/long-horizon.mjs                                   # shows the stages
node benchmark/long-horizon.mjs --model claude-opus-5-6           # shows the plan and the limits
node benchmark/long-horizon.mjs --model claude-opus-5-6 --mock    # free rehearsal
node benchmark/long-horizon.mjs --model claude-opus-5-6 --paid --max-total-usd <n>
```

`--tasks`, `--trials`, and `--effort` change the plan. If a run is interrupted, the finished ones are kept, and `--resume <folder>` continues with the next. An interrupted run starts again from its first stage.

A paid run starts only if `longHorizon.approvedToRun` is `true` in `benchmark/plan.json`, a spending limit is given, there are no uncommitted changes, and it runs in WSL2.

The [Windows guide](WINDOWS.md) lists every step, from installing Ubuntu to opening the report.

## Publish

```bash
node scripts/results.mjs --publish <folder> --name <short-name>
```

This accepts only finished paid runs. It copies the results, the report, and Claude's changes to `benchmark/results/long-horizon/`, checks them for private data, and updates the [results page](RESULTS.md) and the chart in the README.

## Limitations

- Two projects are examples, not a sample of all long work. A difference here is a reason to look closer, not proof.
- The runs are long, so there will be few of them. The number of trials is always published.
- Real people answer questions during long work. Here nobody does.
- Six stages may not fill the context window. Whether Claude Code compacts the conversation depends on the model and the run.
- The projects and the skills have the same authors, and the hidden checks are public on GitHub.
