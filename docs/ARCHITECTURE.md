# Architecture

**Status:** approved by the maintainer on 2026-12-22. The foundation (M1) and the six skills (M2) are built. The runner and the tasks of all three benchmark tracks work with a simulated API, and the [24-run pilot](BENCHMARK.md#what-the-pilot-showed) ran with real models. It is too small to show whether the skills help. The evidence behind each decision is in [RESEARCH.md](RESEARCH.md).

## Overview

| Part | Contents | Who uses it |
| :- | :- | :- |
| `workflow-lab` plugin | Six skills. Markdown only, no executable code | Everyone who installs the toolkit |
| `benchmark/` | The runner, and the tasks of the controlled and the long-horizon track | Maintainers |
| `community-benchmarks/` | Eight topics, and results from team members and contributors | Anyone |
| `scripts/` and `test/` | Checks that enforce the rules on this page | Contributors and CI |

```text
User's request
   │
   ▼
Claude Code compares it with the skill descriptions   (built in, no router of ours)
   │
   ├── no match ──► Claude Code works as usual
   │
   └── match ─────► the skill's instructions load ──► Claude works ──► a check passes or fails
```

## Repository structure

Items marked with `*` don't exist yet.

```text
claude-workflow-lab/
├── .claude-plugin/marketplace.json
├── plugins/workflow-lab/
│   ├── .claude-plugin/plugin.json
│   ├── README.md
│   └── skills/<name>/SKILL.md
├── benchmark/
│   ├── plan.json                   # models, arms, run counts, and approvals
│   ├── third-party.json            # fixed versions of other authors' skills
│   ├── loading-prompts.json        # practice requests for each automatic skill
│   ├── loading-test.json, .mjs     # prepares the loading test of a release candidate
│   ├── skill-versions.json         # hashes of the skills behind the published results
│   ├── run.mjs                     # controlled track
│   ├── long-horizon.mjs            # long-horizon track
│   ├── community.mjs               # community track, for contributors
│   ├── lib/                        # isolation, leak checks, measurements, browser, grading, review, report
│   ├── tasks/<task-id>/            # prompt, starting files, and hidden checks
│   ├── long-horizon/<task-id>/     # the same, with six stages
│   └── results/<track>/            * published runs of the two tracks above
├── skill-candidates/<version>/     # changed skills that nobody has tested yet
├── community-benchmarks/
│   ├── topics/<topic-id>/          # brief, prompt, starting files, and hidden checks
│   ├── results/                    # one folder for each submission
│   └── verified.json               # the submissions whose scores were confirmed
├── scripts/
│   ├── check.mjs                   # repository rules, needs only Node.js
│   ├── check-community.mjs         # checks results from contributors
│   ├── results.mjs                 # publishes runs, and writes RESULTS.md and the charts
│   ├── claude-check.mjs            # validation and install test with Claude Code
│   ├── demo.mjs                    # records the animated demo in the README
│   ├── demo/                       # the page that the demo is recorded from
│   └── lib/
├── test/
├── .github/workflows/ci.yml
└── docs/                           # these documents, GUIDE.md for users, and images in assets/
```

## Skills

### The six MVP skills

| Skill | Started by | Loads when | What it adds |
| :- | :- | :- | :- |
| `visual-polish` | Claude or user | A page or interface is being built or improved, and its look matters | Render it, look at it, fix what is wrong, and look again |
| `test-strength` | Claude or user | Tests are being written or improved | Break the code on purpose to confirm each new test can fail |
| `root-cause` | Claude or user | Something fails and the cause isn't known | Get a failing check first, then state the cause with evidence, then edit |
| `math-check` | Claude or user | The result depends on a calculation or derivation | Calculate with a tool, then confirm by a second method |
| `task-brief` | User only | `/workflow-lab:task-brief` | Turn a request into a goal, limits, and a check that passes or fails |
| `handoff` | User only | `/workflow-lab:handoff` | Write a short, verified note to carry across `/clear` |

`task-brief` hands its result to plan mode or `/goal`; it doesn't replace them. `handoff` writes a file only when the user gives a path. Otherwise it prints the note.

`test-strength` changes working code for a moment. It must do that in a temporary copy, or restore the file and confirm with `git diff` that nothing is left behind.

### What `visual-polish` covers

Visual quality is one of the reasons this project exists, so the skill is part of the MVP and of the pilot.

1. Use the project's existing colours, type, and spacing. If there are none, choose a direction that suits the subject.
2. Render the page at a narrow and a wide size, including states such as empty, long text, and keyboard focus.
3. Look at the screenshots, fix the most visible problems, and render again. Stop after two rounds.
4. Report what changed, with the final screenshots.

It leaves other work to tools that already do it:

| Work | Handled by |
| :- | :- |
| Charts and dashboards | `/dataviz`, built in |
| Mockups on a canvas | `/design`, built in |
| Broad advice on style and typography | `frontend-design`, Anthropic's own plugin |

The skill uses a browser that is already installed and never installs one. A separate file, `rendering.md`, holds the browser commands and loads only when they are needed. It also covers a trap: headless Chrome doesn't go narrower than 500 pixels, so a plain phone-size screenshot shows a page that looks cut off when it isn't. If there is none, it reviews the code only and says that nothing was rendered.

### Rules for every skill

`scripts/check.mjs` enforces the rules marked with ✓.

- **One testable claim.** Each skill has one main metric in [BENCHMARK.md](BENCHMARK.md).
- **Small.** ✓ See [Context cost](#context-cost).
- **Key instructions first.** Only the start of a skill is restored after compaction.
- **Evidence, not reasoning.** Ask for the command and its output, or the screenshot. Never ask for a chain of thought.
- **User instructions win.** Each skill says that the user's request and `CLAUDE.md` take priority over it.
- **No `model`, `effort`, or `allowed-tools`.** ✓ These would change the user's own choices or permissions.
- **No model names.** ✓ Skills must work with any model.
- **Markdown only.** ✓ No scripts, and no commands that run while the skill loads.
- **Safe names.** ✓ No name that matches a built-in command, because a skill copied into a project has no namespace.

## Context cost

A skill uses context in three separate ways. The 300-token target covers only the first.

| Cost | What it is | When it is paid | Limit | Measured by |
| :- | :- | :- | :- | :- |
| **Discovery** | Names and descriptions of the four automatic skills | Every session, even if no skill is used | 300 tokens for all four together | `scripts/check.mjs`, estimated from length |
| **Activation** | The instructions of a skill that loads | Only in sessions that use the skill. They then stay in context | 1,500 tokens and 150 lines for each skill | `scripts/check.mjs`, estimated from length |
| **Extra work** | Additional steps, tool output, and screenshots that the skill leads to | Only in sessions that use the skill | No fixed limit. It counts towards the cost rule for keeping a skill | The benchmark, by comparing both arms |

- A session that uses no skill pays at most about 300 tokens. One that uses a single skill pays up to about 1,800 plus the extra work, which can be far larger than both.
- The two skills that only a user can start have no discovery cost, because Claude isn't told about them. `claude plugin details` still counts them in its total.

**Current size:** the four automatic skills use about 288 tokens for discovery. The skill bodies take about 490 to 900 tokens each when loaded.

These figures come from `claude plugin details` on Claude Code 2.1.355 while signed in, when it uses Anthropic's token counter. Without a sign-in it only guesses, and reported about 30% less for the same files. CI has no sign-in, so `scripts/check.mjs` estimates from text length instead, at 2.8 characters per token. That matches the real discovery count and overstates the bodies by up to 15%. The benchmark also measures the cost from the first request of each run.

## Installation

| Route | How | Skill names |
| :- | :- | :- |
| Plugin, for one person | Install `workflow-lab` from this repository's marketplace | `/workflow-lab:root-cause` |
| Plugin, for a team | List it in the project's `.claude/settings.json`. Each person still installs it once | `/workflow-lab:root-cause` |
| Project copy | Copy the chosen skill folders into `.claude/skills/` | `/root-cause` |
| Development | `claude --plugin-dir plugins/workflow-lab` | `/workflow-lab:root-cause` |

### What installing changes

The toolkit has no install script and nothing in it can edit files. It never changes permissions, model, effort, or `CLAUDE.md`.

Claude Code itself keeps a record of every plugin a user installs. For this plugin it adds one entry under `enabledPlugins` and one under `extraKnownMarketplaces` in the user's `settings.json`, and may reorder the file. `claude plugin uninstall workflow-lab@workflow-lab` removes the first entry and `claude plugin marketplace remove workflow-lab` the second. The two keys can stay behind, empty. No plugin can avoid this. Someone who wants no change to `settings.json` can use the project copy or `--plugin-dir`.

`scripts/claude-check.mjs` tests this on every pull request. It installs and removes the plugin in a temporary configuration that already has a model, effort level, permissions, another plugin, and `CLAUDE.md` files, and fails if any of them change.

## Model support

The toolkit has no model setting and names no model in its skills. The models to test are listed in `benchmark/plan.json`, so adding one is a change to data, not to code.

| Model | Status |
| :- | :- |
| Claude Opus 5.6, Claude Opus 5.5 | In the first evaluation. Used in the pilot |
| Claude Sonnet 5.6, Claude Sonnet 5.5 | In the first evaluation. Used in the pilot |
| Claude Fable models | Not in the first evaluation, because the maintainer has no access |
| Any other model | Not planned |

The skills may work on models that aren't tested, but this project makes no claim about compatibility or performance there. Known differences between the four models are in [RESEARCH.md](RESEARCH.md#models-in-the-first-evaluation).

## Decisions

Each decision can be reversed. The last column says what would make us reconsider.

| # | Decision | Why | Reconsider if |
| :- | :- | :- | :- |
| D1 | The plugin ID is `workflow-lab` | Names starting with `claude-` are rejected | The rule changes |
| D2 | No router or always-on instructions | Claude Code already matches requests to descriptions | Activation stays under target after two rounds of description edits |
| D3 | The plugin may contain only Markdown | Users can review it quickly, and it can't change their setup | A skill needs a script to work |
| D4 | `visual-polish` is about rendering and checking, not style advice | Style advice already exists in an official plugin | The benchmark shows that rendering adds nothing |
| D5 | Use `claude plugin eval` for loading tests, and our own runner for outcomes | The built-in tool can't run hidden tests or fix the effort level | It gains custom graders |
| D6 | Checks and runner are plain Node.js with no packages | Contributors get one tool to install, and users get none. The runner has grown to about 3,100 lines, far more than the 600 first planned, mostly for isolation, grading, and three tracks | The full evaluation needs much more code, or a package would replace most of it |
| D11 | Rehearse with the real Claude Code and a simulated API | Mock data alone would miss how Claude Code really behaves. Rehearsals already found a shared temporary folder, a blocked plugin file, and a setting that changed the permission mode | Claude Code offers its own offline mode |
| D12 | Three tracks share one runner but never their results | Isolation and equal conditions are written and tested once. Mixing runs from different settings would produce numbers that mean nothing | A track needs a different kind of session |
| D13 | Third-party skills are downloaded at a [fixed commit](THIRD_PARTY.md), without hooks | Nothing foreign is stored here, and everyone compares the same version | The comparison should cover complete plugins |
| D14 | `task-brief` and `handoff` are compared with the same request in plain words | Asking only one side for a brief or a note would test the request, not the skill | Claude Code gets its own command for either |
| D15 | Changes to an evaluated skill go to `skill-candidates/`, outside the plugin | Results stay tied to the exact text that produced them, and nobody installs an untested version by accident | Skills change so often that branches are simpler |
| D16 | A long run can go on only where a new session starts | That session gets nothing but the project, so a break changes nothing. Anywhere else, a part of the conversation would be lost | Claude Code can restore a conversation in another folder |
| D7 | CI has no credentials and can't call a model | Nobody can spend money through a pull request | A free way to test skills appears |
| D8 | The minimum Claude Code version is 2.1.352 | It is the stable release and the oldest version tested | Someone tests an older one |
| D9 | No skills for coding or code review | The built-in features cover them | A measured gap appears |
| D10 | A skill without a measured benefit is removed | Unproven instructions cost tokens and can cause side effects | Never |

## Testing strategy

| Level | What it checks | Command | Calls a model |
| :- | :- | :- | :- |
| Repository rules | Token limits, banned fields, loading prompts, links, private data, packages, CI safety, run counts, tasks, and that the published figures match the data | `npm run check` | No |
| Unit tests | Each rule catches the mistake it is meant to catch | `npm test` | No |
| Plugin | Validation, install, uninstall, unchanged settings, and that every skill is found | `npm run check:claude` | No |
| Skill loading | Right prompts load the skill, near misses don't | `claude plugin eval`, with the files from `node benchmark/loading-test.mjs --prepare` | Yes |
| Benchmark rehearsal | Isolation, equal conditions, measurements, and grading, with a simulated API | `npm run check:benchmark` for the controlled track, `npm run check:tracks` for the other two | No |
| Outcome | Hidden checks, tokens, latency, and cost against plain Claude Code | `node benchmark/run.mjs --paid` | Yes |

CI runs everything that doesn't call a model, once for each update of a pull request. A newer commit cancels the older run. Loading and outcome tests use a paid account and always need the maintainer's approval.

## Deferred until after the first evaluation

- **Repository research skill.** `/deep-research` covers the web. Whether a skill for local files is useful is still open.
- **`workflow-lab-gate`.** An optional second plugin that runs a check command, chosen by the user, before Claude finishes a turn. The research on it is kept in [RESEARCH.md](RESEARCH.md#hooks-and-mods-4-16). The main open question is that it wouldn't run for people on Team or Enterprise plans by default.

## Risks

| Risk | Likelihood | Effect | Response |
| :- | :- | :- | :- |
| The skills have run with a model only in the pilot | Certain | Unclear or badly worded instructions | Read what the pilot sessions did, and expect changes |
| The tasks are too easy to show a difference | Certain for the three pilot tasks | A benchmark that can't answer its question | Make them harder until plain Claude Code sometimes fails |
| A skill gives no measurable benefit | High | Fewer skills ship | Accept it and publish the result |
| The full evaluation costs too much | High | Fewer models, tasks, or trials | Measure cost in the 24-run pilot, then choose a size |
| Visual quality is hard to grade | High | Unclear result for a core skill | Combine rendered checks with blind human choices |
| `visual-polish` does no better than a one-line request | Medium | The skill isn't worth its cost | Compare it with that one line before release |
| Community results are read as proof | Medium | Misleading claims | Keep them in their own section and chart, and say what was confirmed |
| A skill loads when it shouldn't | Medium | Wasted tokens and odd behaviour | Test near-miss prompts and keep descriptions narrow |
| Results differ between models | High | Misleading claims | Report each model separately and name it in every claim |
| Claude Code changes | High | Broken features or outdated results | Record the version with every result |
| A new built-in feature replaces a skill | Medium | Redundant skill | Check the built-in list before each release |
| `test-strength` leaves broken code behind | Low | Damage to the user's work | Use a temporary copy and test for leftover changes |
