# Skill versions

A result belongs to the exact text of a skill. This page says which version was evaluated, what we found out about when skills load, and which changes are waiting.

| Version | Where | Status |
| :- | :- | :- |
| `0.0.0` | [`plugins/workflow-lab`](../plugins/workflow-lab) | Evaluated in the [pilot](BENCHMARK.md#what-the-pilot-showed) and the [follow-up](FOLLOW_UP.md), and used for the [long-horizon runs](LONG_HORIZON.md#the-comparison) |
| `0.1.0-rc.1` | [`skill-candidates/0.1.0-rc.1`](../skill-candidates/0.1.0-rc.1) | **Untested.** No model has run it, and it isn't part of the plugin |

[`skill-versions.json`](../benchmark/skill-versions.json) holds a hash of every evaluated skill. `npm run check` fails if one of them changes under the same version number, and a paid long-horizon run refuses to start with other skills.

## Why two skills didn't load

These are observations from [48 published runs](RESULTS.md), read together with the events of the sessions. There was one run for each combination, so chance and a pattern can't be told apart.

### `math-check`: 0 of 2

Only the follow-up had a task for this skill, `shared-costs`. In both runs with the toolkit, the skill was listed and could be loaded, but wasn't.

- **The description may not fit.** It speaks of "an answer" that depends on a calculation. The request was to write code that splits amounts. None of our practice prompts asks for code either, so we never noticed.
- **The skill may not be needed.** All four sessions of this task, including the two without the toolkit, confirmed their result with a second calculation without being asked. That is what the skill is for.

A better description can only solve the first problem. If the skill still adds nothing once it loads, it should be [removed](BENCHMARK.md#rule-for-keeping-a-skill).

### `test-strength`: 4 of 6

It loaded with Opus 5.6 and Sonnet 5.6 in both of their tasks. It didn't load with Opus 5.5 and Sonnet 5.5 in the pilot, although the request to write tests matched the description closely.

- **A possible reason:** the description starts with what the skill does, and says only afterwards when to use it. [Claude Code's documentation](https://code.claude.com/docs/en/skills) recommends putting the main use first. Its reason is that very long descriptions are cut off, which can't happen to ours, so this is only a guess.
- **It made a different kind of difference.** Opus 5.5 broke a copy of the code on purpose without the skill, which is the skill's main step. Sonnet 5.5 didn't.

## What the release candidate changes

Only two descriptions. The instructions of all skills stay the same, because nothing in the results speaks for or against them.

| Skill | Version `0.0.0` | Version `0.1.0-rc.1` |
| :- | :- | :- |
| `math-check` | Calculates with a tool and confirms the result by a second method. Use when an answer depends on arithmetic, statistics, probability, units, money, dates, or a formula. Not for trivial sums. | Confirms calculations by a second method. Use when an answer **or code** has to get money, dates, units, statistics, probability, or a formula exactly right. Not for trivial sums. |
| `test-strength` | Checks that tests can really fail by breaking the code on purpose. Use when writing or improving tests, or when asked whether tests are good enough. Not for just running tests. | **Use when writing, adding, or improving tests**, or when asked whether tests are good enough. Checks that they can really fail by breaking the code on purpose. Not for just running tests. |

This could also make things worse. `math-check` might load for ordinary code that only mentions a date or a price.

## The loading test

`node benchmark/loading-test.mjs` compares when both versions load. It is prepared but **not approved and not run**.

- **Cases:** 12 [requests](../benchmark/loading-test.json) that were never used before. For each changed skill, three should load it and two should not. Two more check that `root-cause` and `visual-polish` still load.
- **Size:** each case twice, with both versions, on Opus 5.6 and Sonnet 5.6. That is 96 short sessions. The estimate is $5 to $14, and they stop at $15.
- **Tool:** [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals), which is part of Claude Code. It can't fix the effort level, so its sessions aren't comparable with our other tracks.

**Decided in advance,** separately for each skill and model:

1. The candidate is better at loading only if it loads in more of the cases where it should, and in no more of those where it shouldn't.
2. If both versions do the same, the old description stays.
3. Loading is not a benefit. Whether a skill improves the work is a question for the [controlled benchmark](BENCHMARK.md).

## Rules for new versions

1. Change skills only in a folder of `skill-candidates/`. It holds the skills that differ and a README that says why.
2. A candidate becomes a version of the plugin after its loading test, with the maintainer's approval, and under a new number.
3. Results are never carried over from one version to the next.
