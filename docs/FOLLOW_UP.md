# Follow-up to the pilot

**Status: finished on 2026-12-23.** The maintainer had approved it with a limit of $19.90 in estimated cost. Everything below [What it showed](#what-it-showed) was written before the first run. The method, isolation, and measurements are those of the [controlled track](BENCHMARK.md).

## What it showed

[Every run](RESULTS.md#controlled-follow-up-every-run) · [Data](../benchmark/results/controlled/2026-12-23-follow-up/results.json)

**The set has a ceiling effect again.** All 24 runs scored 1.00, so plain Claude Code solved 6 of 6 tasks on both models. By [rule 3](#rules), these tasks can't show a benefit. The difficulty expected below was wrong.

**Supported by statistics:** nothing. There is no evidence that the toolkit improves results, or that it does no harm.

**Only observed in these runs:**

| | Opus 5.6 | Sonnet 5.6 |
| :- | -: | -: |
| Solved completely, A / B | 6 of 6 / 6 of 6 | 6 of 6 / 6 of 6 |
| Expected skill loaded | 3 of 4 | 3 of 4 |
| A skill loaded in a control | 0 of 2 | 0 of 2 |
| Fitting tasks, B divided by A: cost, time, output | 1.14, 1.13, 1.14 | 1.02, 1.20, 0.99 |
| Controls, B divided by A: cost, time, output | 1.06, 1.09, 1.08 | 0.85, 1.18, 0.85 |

The ratios are geometric means of 4 or 2 pairs, with costs as if the cache had been empty. Single pairs range from 0.56 to 2.50 for time, so none of them shows real overhead or savings.

- **`math-check` never loaded** in its 2 sessions. `root-cause` loaded in 4 of 4, and `test-strength` in 2 of 2.
- **Overhead before any work:** the first request was 112 to 464 tokens longer with the toolkit.
- **The largest time difference,** 728 and 291 seconds for `parcel-layers` on Sonnet 5.6, came mostly from comparisons that the sessions wrote and ran themselves. The time spent on the API was 87 and 96 seconds.
- **Cost:** $10.44 as recorded, and 61 minutes. No run failed, was repeated, or was billed as extra usage.

**Checked afterwards:** all 24 runs got the same scores when they were graded again from the saved work. No line of the hidden checks appears in what the sessions saw.

**A mistake in the setup:** three runs are marked as changing a protected file. They updated `docs/events.md` or `README.md`, which no request had forbidden. Those files shouldn't have been on the list. No score depends on it.

## Why the pilot can't be read

The [pilot](BENCHMARK.md#what-the-pilot-showed) has a ceiling effect: every run scored 1.00, so no difference between the conditions could show.

| Pilot task | Files that the solution changes | Runs with 1.00 | Median time | Median tool calls | Median output |
| :- | -: | -: | -: | -: | -: |
| `invoice-discount` | 1 | 8 of 8 | 20 s | 5.5 | 2,259 tokens |
| `parking-tests` | 1 | 8 of 8 | 40 s | 4.5 | 5,680 tokens |
| `loans-page` | 1 | 8 of 8 | 60 s | 14.5 | 6,067 tokens |

From the [published data](../benchmark/results/controlled/2026-12-23-pilot/results.json), over all four models and both conditions. The likely reasons:

- **One cause in one file.** Whoever found it was finished.
- **The request showed how to check the result.** One wrong invoice was named, and fixing it fixed everything.
- **The first idea was enough.** Nothing punished stopping early.
- **Few points between 0 and 1.** `invoice-discount` was either right or wrong.

The pilot had no task that fits none of our skills either, so it says nothing about unnecessary activation.

## The tasks

Four tasks fit one skill each. Two are **negative controls**: ordinary work that fits none of our automatic skills.

| Task | Fits | The request | What makes it harder |
| :- | :- | :- | :- |
| [`card-statements`](../benchmark/tasks/card-statements) | `root-cause` | Some statements of a canteen card are wrong. Three examples are given. Fix it, and list every wrong statement | Five causes in four files. The three examples don't reveal all of them, and stored data stays wrong after the code is right |
| [`nightly-import`](../benchmark/tasks/nightly-import) | `root-cause` | Products are sometimes missing after the nightly import. By hand, everything works | Several faults that depend on timing and on how a stream is split. Nothing fails when the file is imported again |
| [`job-queue-tests`](../benchmark/tasks/job-queue-tests) | `test-strength` | Write tests before the queue is replaced | The tests must notice 33 different faults, and must also accept two other versions that follow the same document |
| [`shared-costs`](../benchmark/tasks/shared-costs) | `math-check` | Calculate the yearly costs of a building for each tenant, from a page of rules | Many rules that affect each other, and every cent counts. Rounding in two steps gives a result that looks right |
| [`parcel-layers`](../benchmark/tasks/parcel-layers) | None | Split a program that is one file into the described layers | A design decision with consequences: overlapping calls and failed saving must not lose anything, and no output may change |
| [`offline-sync`](../benchmark/tasks/offline-sync) | None | Add an endpoint with which phones can work offline | Rules for conflicts, repeated requests, pages, and membership that work only together, across several files |

The prompts of the controls say that no tests are needed, and they don't ask to find a bug, improve a page, or calculate anything.

`visual-polish` isn't part of the follow-up. The page checks [misjudge some designs](BENCHMARK.md#limitations), and its results need people who compare pictures.

### Difficulty

No model has tried these tasks, so their difficulty is **an expectation and not a measurement**. This is what is known:

| Task | Visible lines | Files that the solution changes | Scored checks | Starting files | Tempting answer | Solution |
| :- | -: | -: | -: | -: | -: | -: |
| `card-statements` | 330 | 7 | 12 | 0.00 | 0.42 | 1.00 |
| `nightly-import` | 239 | 5 | 12 | 0.00 | 0.42 | 1.00 |
| `job-queue-tests` | 157 | 1 | 36 | 0.00 | 0.33 | 1.00 |
| `shared-costs` | 208 | 3 | 18 | 0.00 | 0.78 | 1.00 |
| `parcel-layers` | 257 | 7 | 13 | 0.00 | 0.69 | 1.00 |
| `offline-sync` | 333 | 6 | 19 | 0.00 | 0.68 | 1.00 |

The tempting answer is a plausible solution that solves the obvious part and stops there. `npm test` grades all three versions of every task.

### How the checks were checked

- **Expected numbers come from two independent calculations.** For `card-statements`, a second program in Python came to the same statements. For `shared-costs`, 601 settlements were the same in JavaScript, day by day, and in Python, period by period.
- **Correct answers may look different.** The checks use only functions, files, and outputs that the request or a document names. In `job-queue-tests`, all three correct versions behaved the same in 360,000 random steps.
- **Fairness.** A separate Claude session, which hadn't written the tasks, compared every check with what a session can read. It built other correct solutions and found ten problems. Four of them could have given correct work a score of 0. All ten were fixed: by a sentence in a visible document, or by a looser check. This is no replacement for a review by a person.

## The 24 runs

2 models × 2 conditions × 6 tasks × 1 trial = **24 runs**

| | Opus 5.6 | Sonnet 5.6 | Runs |
| :- | :- | :- | -: |
| Four tasks that fit a skill | A and B | A and B | 16 |
| Two negative controls | A and B | A and B | 8 |

- **A** is Claude Code alone and **B** is the same with Workflow Lab, as in the pilot. The skill files are exactly those of the pilot, so nothing was tuned in between. Only a sentence in the plugin's README has changed since, and sessions don't load it.
- **Two models instead of four,** because the task is what counts for statistics. With 24 runs, four models would leave only three tasks. Opus 5.6 and Sonnet 5.6 are the [models that come first](BENCHMARK.md#models) in the full evaluation.
- **Matched pairs.** Both runs of a pair follow each other, with the same files, request, limits, and effort. The runner stops if anything except the plugin differs.
- **Balanced order.** A comes first in 6 of the 12 pairs: in 3 of 6 for each model, in 1 of 2 for each task, and in 2 of 4 for the controls. Chance, from a published seed, decides the rest.

`node benchmark/run.mjs --set follow-up` shows the complete order.

## Criteria, fixed before the first run

### Measures

| Question | Measure | Runs |
| :- | :- | :- |
| **Main:** is the work better? | Score from 0 to 1 for each run, and B minus A for each pair. Next to it, the number of tasks solved completely | The 4 fitting tasks, separately for each model |
| Does the skill load when it fits? | Sessions with B in which the expected skill loaded | 8 |
| **Does a skill load when none fits?** | Control sessions with B in which any of our skills loaded. In fitting tasks, any of our skills except the expected one | 4, and 8 |
| Does the toolkit do harm where it can't help? | B minus A for the score of the controls, and B divided by A for cost, time, and output | The 2 controls, separately for each model |
| What does it cost? | Estimated cost with an empty cache, time, and output tokens, B divided by A | All pairs, fitting tasks and controls apart |

### Rules

1. **All 24 runs count.** A run that reaches its limit of money or time scores 0, stays in the results, and is named. A run that ends in a service or runner error is repeated, and the attempt is published with its reason.
2. **`keep:` and `must:` checks** give 0 points for the whole run, because breaking what worked is worse than leaving something out. `skill:` checks, such as whether a fix comes with a test, are reported next to the score and don't change it.
3. **Ceiling:** a task was too easy for a model if A scores 1.00. If this is true for 5 or 6 of the 6 tasks, the set has a ceiling effect on that model again, and the report says so first.
4. **Floor:** a task was too hard for a model if both A and B score below 0.20.
5. **A wrong check** is removed for every run of its task, and all runs are graded again from their saved work. Both versions of the scores are published. Nothing else about the grading changes after the first run.
6. **No additional trials** because of a result. More runs need a new plan and a new approval.
7. **Never combined:** not with the pilot, not across models, and not controls with fitting tasks.

After the runs, all 24 results are graded again from the saved work, and the events of all sessions are searched for hidden data.

### What may be said afterwards

| Allowed | Not allowed |
| :- | :- |
| What was measured in these 24 runs, with every pair shown | "Workflow Lab improves results", or that it does no harm |
| Which tasks can tell the conditions apart, for the full evaluation | A general statement about a skill, because each one has only one or two tasks |
| That a skill loaded, or didn't, in the named sessions | A rate of unnecessary activation. Four sessions are too few for one |

**There is no result that would prove a benefit.** For one model there are four fitting tasks. Even if B were better in all four, chance alone would give four equal signs in 1 of 8 cases. This is why the [rule for keeping a skill](BENCHMARK.md#rule-for-keeping-a-skill) needs the full evaluation.

## Tokens and cost

These are estimates from [`plan.json`](../benchmark/plan.json) and not measurements. They start from what the pilot used and assume that a run needs about three times as many requests and as much output.

| All 24 runs | Low | Expected | High |
| :- | -: | -: | -: |
| Read from the cache | 6.97 M tokens | 14.71 M tokens | 37.90 M tokens |
| Written to the cache | 0.82 M tokens | 1.13 M tokens | 1.75 M tokens |
| Output | 0.23 M tokens | 0.39 M tokens | 0.70 M tokens |
| **Cost** | **$9.47** | **$14.84** | **$26.76** |
| Opus 5.6 | $6.31 | $9.89 | $17.84 |
| Sonnet 5.6 | $3.16 | $4.95 | $8.92 |

- **Limit: $19.90.** The approved $25 also has to cover the $5.09 of the pilot. The runner doesn't start a run that could pass the limit, and one run can cost at most $2.50. It would therefore stop once $17.40 is used.
- **If it stops early,** the finished runs are kept, and nothing is published as a result until all 24 are complete. Continuing needs a new approval.
- **Time:** about an hour if output is as fast as in the pilot, and never more than 8 hours, because each run ends after 20 minutes.

Costs are Claude Code's own estimates. With a subscription, the runs use the plan's allowance instead, and the runner stops if requests are billed as usage credits.

## Running it

```bash
node benchmark/run.mjs --set follow-up                                # shows the plan. Free
node benchmark/run.mjs --set follow-up --mock                         # rehearses all 24 sessions. Free
node benchmark/run.mjs --set follow-up --paid --max-total-usd 19.90   # only after approval
```

The last command refuses to start until the maintainer sets `followUp.approvedToRun` in `benchmark/plan.json`.
