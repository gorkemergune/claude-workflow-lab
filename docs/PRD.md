# Product requirements

**Status:** approved by the maintainer on 2026-12-22, with changes that are included here.

## Problem

Claude Code works well by default, and its built-in commands cover most general workflows. Three problems remain for people who want to improve on that:

1. **Shared prompt collections are rarely tested.** Users can't tell whether a skill helps, does nothing, or makes results worse.
2. **Added instructions have a cost.** They use context in every session and can change behaviour in ways nobody checked.
3. **Some work looks finished when it isn't.** A bug fix can hide a symptom, a test can be unable to fail, a number can be wrong without looking wrong, and a page can break at a size nobody opened.

## Product

Claude Workflow Lab is a small set of skills for Claude Code, and the benchmark that decides which of them are worth keeping.

## Users

| User | Needs |
| :- | :- |
| Developer using Claude Code every day | Better results on hard tasks without learning new commands |
| Developer without a design background | Pages that look good and hold up at every size |
| Team lead | A setup that is easy to review, share, and remove |
| Skill author | A repeatable way to measure whether a skill helps |

## Goals

- Improve results in visual work, test writing, debugging, and calculations, as shown by a published benchmark.
- Use at most 300 tokens in a session where no skill is needed.
- Work next to any existing `CLAUDE.md`, settings, and plugins without changing them.
- Find out whether Claude Sonnet 5.6 with the toolkit can approach or outperform plain Claude Opus 5.6 on specific tasks.
- Let anyone repeat the benchmark and check the claims.

## Not in scope

- Replacing or wrapping built-in features such as `/code-review`, `/verify`, plan mode, `/goal`, `/design`, `/dataviz`, or `/deep-research`.
- General advice on how to write code.
- Choosing the user's model, effort level, or permissions.
- MCP servers, external services, accounts, or usage tracking.
- Claims about models that haven't been tested, including Claude Fable.
- Support for other coding agents.

## Requirements

### Skills

| ID | Requirement |
| :- | :- |
| S1 | Claude loads the four automatic skills from their descriptions, with no command needed |
| S2 | The two user-only skills use no context until someone starts them |
| S3 | Each skill ends in a check that passes or fails, or says clearly that no check was possible |
| S4 | The user's request and project instructions take priority over a skill |
| S5 | A skill never changes the model, effort level, or tool permissions |
| S6 | Skills don't name or depend on a specific model |

### Context cost

The three kinds of cost are explained in [ARCHITECTURE.md](ARCHITECTURE.md#context-cost).

| ID | Requirement |
| :- | :- |
| C1 | **Discovery:** the names and descriptions of all automatic skills use at most 300 tokens together |
| C2 | **Activation:** the instructions of one skill use at most 1,500 tokens, and only when it loads |
| C3 | **Extra work:** the additional tokens spent while following a skill are measured and reported for each model |

### Installation

| ID | Requirement |
| :- | :- |
| I1 | It can be installed as a plugin or by copying skill folders into a project |
| I2 | The skills need nothing except Claude Code. `visual-polish` also uses a browser if one is already installed |
| I3 | Installing it changes no existing setting, permission, model choice, or `CLAUDE.md` file. Claude Code's own record of the installed plugin is the only addition |

### Benchmark

| ID | Requirement |
| :- | :- |
| B1 | It compares Claude Code with and without the toolkit under identical conditions, separately for each model |
| B2 | It covers Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5 |
| B3 | It records correctness, skill activation accuracy, tokens, latency, and cost for both arms |
| B4 | It repeats trials and reports uncertainty |
| B5 | It publishes raw data and failed results |
| B6 | It never starts a paid run without the maintainer's approval |

## MVP

**Included**

- `workflow-lab` with `visual-polish`, `test-strength`, `root-cause`, `math-check`, `task-brief`, and `handoff`
- The benchmark runner and the 24-run pilot
- Checks in CI that don't call a model

**Left until after the first evaluation**

- A skill for research in a repository
- The optional `workflow-lab-gate` plugin
- Fable, other models, and other effort levels

An MVP with fewer than four automatic skills is acceptable. A skill that shows no benefit is removed before release.

## Acceptance criteria

The first release is ready when all of these are true:

1. `npm run check`, `npm test`, and `npm run check:claude` pass, and so does CI.
2. The discovery cost of `workflow-lab` is at most 300 tokens.
3. Every skill body is within 150 lines and 1,500 tokens.
4. Each automatic skill meets the loading targets in [BENCHMARK.md](BENCHMARK.md).
5. Each automatic skill that ships meets the [rule for keeping a skill](BENCHMARK.md#rule-for-keeping-a-skill) in a published result.
6. On the unrelated tasks, the mean score on every tested model falls by no more than 5 points.
7. In all compatibility tests, the project's `CLAUDE.md` wins over the skill.
8. Installing and uninstalling the plugin leaves every existing setting and `CLAUDE.md` file unchanged.
9. The documentation names the tested models and makes no claim about others.
10. Someone else can repeat the pilot from the documentation alone.

Criteria 4 to 7 need the full evaluation, which isn't approved yet.

## Success after release

These are measured only from public information, because the toolkit collects nothing:

- Other people publish benchmark runs, including ones that disagree with ours.
- Contributors propose skills together with a benchmark.
- Reported cases of a skill loading at the wrong time go down between releases.
