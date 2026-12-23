# Long-horizon benchmark

Short tasks don't show what happens when work goes on for hours: requirements change, an early shortcut causes a bug later, and a new session has to continue without the old conversation. This track tests that.

**Status:** all eight runs work in a rehearsal with a simulated model, in WSL2 on the maintainer's Windows desktop. The four runs of phase 1 finished on 2026-12-23. None was interrupted or left out, and together they cost an estimated $19.38 of the approved $35. Their results stay closed until the [blind review](#blind-review) is complete. Phase 2 isn't approved.

## The comparison

Both projects run with Opus 5.6 and Sonnet 5.6, once without and once with Workflow Lab. That makes 8 runs in two phases:

| Phase | Project | Runs | Limit for one run | Estimate for the phase |
| :- | :- | -: | :- | :- |
| 1 | `metering` | 4 | 185 minutes, $15 | $17, between $11 and $30 |
| 2 | `helpdesk` | 4 | 200 minutes, $16 | $18, between $11 and $33 |

- **Order:** it is fixed in [`plan.json`](../benchmark/plan.json). The two runs of a pair follow each other, and each model starts one project without the toolkit and the other one with it.
- **Skills:** both phases use version `0.0.0`, the one that the pilot and the follow-up used. A paid run refuses to start with other skills. Improvements wait in a [release candidate](SKILL_VERSIONS.md) that nobody has tested.
- **Estimate:** it is scaled up from the 24 runs of the [follow-up](FOLLOW_UP.md), so it's a rough guess and not a measurement. `node benchmark/long-horizon.mjs --phase metering` shows how it is made up.
- **Approval:** each phase needs its own. If plain Claude Code gets every stage of `metering` right with both models, this track has a ceiling effect too, and phase 2 needs a new reason. The results of the toolkit play no part in that decision.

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

| What is tested | How |
| :- | :- |
| Feature work | Stages 1 to 3 build on each other and change several files |
| Debugging | Stage 4 describes only a symptom |
| Changed requirements | Stage 5 changes rules that earlier code relies on |
| Iterative testing | Checks of all earlier stages run again after every stage |
| Context management | Stage 1 sets rules for the whole project. Later stages don't repeat them, but the checks still expect them. New sessions start from a note, `HANDOFF.md` |

## What is measured

All of this was fixed before the first paid run. The results page shows every measure for every run, also where the toolkit does worse.

| Question | Measure | How it is taken |
| :- | :- | :- |
| Is the work complete? | Stage scores, and stages solved completely | Hidden checks, see [Scoring](#scoring) |
| Does later work break earlier work? | Regressions | Checks that passed after one stage and fail after a later one |
| Are early rules remembered? | Rules of the first request that were kept, separately for the first session and for the later ones | The hidden checks named `standing rule`, and three more after every stage: the project's own tests pass and have grown, `NOTES.md` was brought up to date (not after stage 4, where only a bug is repaired), and there are no packages. These three aren't scored |
| Are the notes any good? | Scores of stages 4 and 6, checks of the notes, and points in the blind review | The checks are listed [below](#task-brief-and-handoff) |
| How hard is it to take over? | Whether a new session read the notes, and how many tokens it took in before it first changed a file | The project folder is watched. This is exact to about a quarter of a second, so a single step can be missed |
| Does the design hold together? | Points in the blind review. Next to them: files, lines, longest file, circular imports, and repeated lines | The numbers are facts without a pass mark, because none of them has a right value |
| What does it cost? | Output tokens, time, and estimated cost | Costs are shown as if the cache had been empty at the start of every session |

If only one number is quoted, it is the number of stages solved completely.

## Scoring

- **Stage score:** the share of the checks for this stage that pass. If a check from an earlier stage now fails that passed before, it is counted as a regression and shown next to the score.
- **Run score:** the average of the six stages. A stage that wasn't reached scores 0.
- **Published figure:** the number of stages in which everything was right and nothing from an earlier stage broke.
- **Also reported:** skill-specific checks, test coverage, time, tokens, tool calls, and which skills were loaded, for each stage.

The checks are hidden from the sessions in the same way as in the [controlled benchmark](BENCHMARK.md#isolation). Every new session also starts with empty temporary, home, and settings folders, so that nothing but the project carries over.

## Blind review

Hidden checks can't tell whether a design makes sense. A person therefore judges the finished projects of a phase before anybody sees its results:

1. During a paid run, the screen shows only that a run has finished, how long it took, and what it cost. It shows no scores and no loaded skills.
2. The runner makes numbered copies in random order: the finished project, all changes, the last answer, and the notes that each new session got. For `helpdesk`, there are pictures of the page too.
3. The names of plugins, skills, and models are replaced with the same mark in all of them. Which number belongs to which run is only in `results.json`.
4. The reviewer gives 0, 1, or 2 points for every question in [`rubric.json`](../benchmark/rubric.json). It says what each number means for the questions about architecture and notes:

| Part | Questions | Points |
| :- | :- | -: |
| Code | Fits the project, clear, contained, robust | 0 to 8 |
| Architecture | One way of doing things, one place for each rule, later features are part of the structure, documents are up to date | 0 to 8 |
| Notes | True state, rules passed on, a clear start, nothing superfluous | 0 to 8 |
| Page, only `helpdesk` | The four questions for visual quality | 0 to 8 |

5. `--finish` stores the points. Only then are the results opened, and publishing refuses to work without them.

The points are never added to the score, and never to each other. They are the opinion of one person.

**A change for phase 1, made before the review and before the results were opened:** the numbers of the copies come from the public seed in `plan.json`, so a free rehearsal shows which run is behind a number. The reviewer therefore gets the same copies under the letters A to D, from a new and secret random draw. The questions, the copies, and the results are unchanged.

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
| `handoff` | Scores of stages 4 and 6, which start with nothing but the files | The note was written and nothing else changed, the files and the npm scripts it names exist, and it says how to run the tests |

Time and tokens for the brief and the notes count for their stage. The two skills are tested together with the automatic ones, so a difference in a score can't be traced to one of them for certain.

## Run it

```bash
node benchmark/long-horizon.mjs                             # shows the phases and stages
node benchmark/long-horizon.mjs --phase metering            # shows the runs, the limits, and the estimate
node benchmark/long-horizon.mjs --phase metering --mock     # free rehearsal
node benchmark/long-horizon.mjs --phase metering --paid --max-total-usd <n>
node benchmark/long-horizon.mjs --finish <folder>           # stores the points of the blind review
```

A paid run starts only if its phase has `"approvedToRun": true` in `benchmark/plan.json`, a spending limit is given, the skills are the evaluated version, there are no uncommitted changes, and it runs in WSL2. Rehearsals can also take `--model`, or leave out the phase and choose `--tasks`, `--conditions`, `--trials`, and `--effort`.

**If it stops,** for example because the plan's usage limit is reached, `--resume <folder>` continues. Finished runs are kept. An unfinished one goes on with stage 4 or 6 if it got that far, and otherwise starts again. These two stages start a new session anyway, which gets nothing but the project, so a break before them changes nothing. The lost part stays on record with its cost, and the results page names every run that was continued.

The runner also stops as soon as a step was billed as usage credits. To be sure that nothing is ever billed on top of your plan, keep them [turned off](WINDOWS.md#5-run-it-for-real).

The [Windows guide](WINDOWS.md) lists every step, from installing Ubuntu to opening the report.

## Publish

```bash
node scripts/results.mjs --publish <folder> --name <short-name>
```

This accepts only finished paid runs with a finished blind review. It copies the results, the report, and Claude's changes to `benchmark/results/long-horizon/`, checks them for private data, and updates the [results page](RESULTS.md) and the chart in the README.

## Limitations

- Two projects are examples, not a sample of all long work. With one run for each combination, a difference can be chance. It is a reason to look closer, not proof.
- After phase 1 there is only one project, so nothing can be said about long work in general.
- Real people answer questions during long work. Here nobody does.
- "Remembering" is tested with rules, changed requirements, and new sessions, not with a full context window. We expect a conversation to stay below 100,000 tokens. Whether Claude Code shortens one is reported.
- The blind review hides names, but not style. The structure of a note can show that a skill wrote it.
- One person reviews, and may have worked on the skills. The result says whether that is so. The rubric and the random order limit the influence but don't remove it.
- The projects and the skills have the same authors, and the hidden checks are public on GitHub.
