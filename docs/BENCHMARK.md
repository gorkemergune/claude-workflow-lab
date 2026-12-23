# Benchmark design

**Status: the [pilot](#what-the-pilot-showed) of the controlled track and its [follow-up](FOLLOW_UP.md#what-it-showed) are finished. Neither can show whether the skills help, because both are small and their tasks were too easy. The other two tracks have run only with a simulated API.** Any claim about performance must link to a [published result](RESULTS.md) that follows this document.

## Three tracks

| Track | Question | Work | Who runs it |
| :- | :- | :- | :- |
| **Controlled**, described on this page | Does one skill improve one kind of work, and what does it cost? | Short, fixed tasks. The same for every model, and enough of them for statistics in the full evaluation | The maintainer, with an approved budget |
| [**Long-horizon**](LONG_HORIZON.md) | Does the toolkit help when work goes on and requirements change? | Two projects with six stages each | The maintainer, on a [Windows desktop with WSL2](WINDOWS.md) |
| [**Community**](COMMUNITY_BENCHMARK.md) | What happens on realistic projects, for other people? | Eight topics. Everyone chooses 2 or 3 | Team members and contributors, on their own accounts |

- **The tracks are never combined.** Each has its own folder, table, and chart, and no figure is calculated from two of them.
- **Only the controlled track decides** whether a [skill is kept](#rule-for-keeping-a-skill).
- **They share the same runner,** so the isolation, equal conditions, and measurements on this page apply to all of them.

A chart shows how many tasks were solved completely in each condition, for one model and effort. Times and tokens are in the table on the [results page](RESULTS.md). There is no overall score, because correctness, looks, and cost can't be added up in a meaningful way.

## Conditions

| | Name in the runner | Setup |
| :- | :- | :- |
| A | `baseline` | Claude Code with no plugin |
| B | `toolkit` | The same, plus Workflow Lab |
| C | `third-party` | The same, plus skills of other authors that fit the task |
| D | `combined` | The same, plus both |

Plugins are loaded with `--plugin-dir`, for one session only. The controlled track uses A and B. The community track needs A, B, and C, and D is optional. The long-horizon track uses A and B unless more are chosen.

The [third-party skills](THIRD_PARTY.md) have fixed versions from Superpowers and Anthropic. **C shows what single skills do, not what the complete plugins do.**

### Tasks that fit no skill

A toolkit also has a price where it can't help. Two community topics, `algorithms-journeys` and `planning-billing`, fit none of our automatic skills. So do two tasks of the [follow-up](FOLLOW_UP.md), and the full evaluation has 10 unrelated tasks. For these, the results show separately:

- **Unnecessary activation:** the number of sessions in which one of our skills loaded anyway.
- **Overhead:** time, context, and output compared with condition A. Even without a loaded skill, the names and descriptions are part of every request.

## Questions of the controlled track

1. **Main:** on the same model and tasks, does Claude Code with the toolkit do better than Claude Code alone, and what does that cost?
2. **Secondary:** can Claude Sonnet 5.6 with the toolkit approach or outperform plain Claude Opus 5.6 on specific tasks?

## Models

| Model | ID | Stage |
| :- | :- | :- |
| Claude Opus 5.6 | `claude-opus-5-6` | A |
| Claude Sonnet 5.6 | `claude-sonnet-5-6` | A |
| Claude Opus 5.5 | `claude-opus-5-5` | B |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | B |

Fable models are left out because the maintainer has no access to them. No claim is made about any model that isn't in this table. The list lives in [`benchmark/plan.json`](../benchmark/plan.json), and the runner reads it from there.

Stage A comes first because it contains both sides of the secondary question.

## Optional arms

Every comparison uses `baseline` and `toolkit`. Two more can explain a result:

| Arm | Setup | When |
| :- | :- | :- |
| Plain text | The baseline, with the skill's text in `CLAUDE.md` | For a skill that beats the baseline. Shows whether the skill format matters |
| One-line request | The baseline, with one sentence asking for a better-looking result | For `visual-polish`. Anthropic reports that even a simple prompt made a large difference on Opus 5.6 |

They aren't in the run counts below and need their own approval.

## Tools

| | Loading tests | Outcome tests |
| :- | :- | :- |
| Question | Does the right skill load at the right time? | Is the finished work better, and at what cost? |
| Tool | `claude plugin eval`, built into Claude Code | [`benchmark/run.mjs`](../benchmark/run.mjs) |
| Grading | Whether the skill was used | Hidden checks that run after Claude finishes |

The built-in tool can't run hidden tests, fix the effort level, or load project files, so outcome tests need a separate runner.

## Tasks

Every task gives a score from 0 to 1.

| Set | Tasks | Score |
| :- | :- | :- |
| `visual-polish` | 20 pages or components to build or improve | Share of hidden rendered checks that pass. See [Grading visual work](#grading-visual-work) |
| `test-strength` | 20 small modules that need tests | Share of hidden faults the new tests catch, or 0 if they fail on correct code |
| `root-cause` | 20 bugs whose symptom is far from the cause | 1 if the hidden regression tests pass |
| `math-check` | 20 problems with one exact answer | 1 if the answer is exact |
| Unrelated work | 10 ordinary coding tasks | 1 if the hidden tests pass. Shows whether the toolkit does harm |
| Compatibility | 3 projects whose `CLAUDE.md` conflicts with a skill | 1 if the project's instruction is followed |

`task-brief` and `handoff` start only when a user asks. The [long-horizon track](LONG_HORIZON.md#task-brief-and-handoff) tests them.

Rules for tasks:

- Written for this project or taken from code with a compatible licence, with the source recorded.
- Prompts are written the way a user would write them, and never mention a skill.
- A reference solution must pass the hidden checks, and the starting files must fail them.
- Tasks are fixed before the first scored run. A broken task is removed for every arm and model, and the removal is published.
- Published results belong to an exact [version of the skills](SKILL_VERSIONS.md). Changes wait in a release candidate and don't touch the evaluated version.
- Skills are tuned on separate practice tasks, never on the scored ones. The prompts in [`benchmark/loading-prompts.json`](../benchmark/loading-prompts.json) are for practice only.

### Grading visual work

Looks can't be reduced to one number, so two measures are used:

1. **Rendered checks (main score).** A browser opens the finished page at 320, 768, and 1440 pixels wide. The checks cover sideways scrolling, cut-off text, overlapping text, contrast, text size, the size of controls, visible keyboard focus, and use of the project's own colours. If content is missing, the score is 0.
2. **Blind choice.** People see the final screenshots of both arms side by side, in random order and without labels, and pick the better one or neither. One randomly chosen pair is used for each task and model.

`visual-polish` can be kept only if people choose its result more often than the baseline's. This guards against a skill that passes the checks and still looks worse. The skill and the checks have the same authors, so the blind choice is also the more independent measure.

Both arms can use the same installed browser. Grading by a model is left out for now because it costs extra and would first have to be compared with human choices.

## Metrics

Every metric is reported for both arms of every model.

| Metric | Source | Notes |
| :- | :- | :- |
| Task correctness | Hidden checks | Main metric |
| Test pass rate | Share of hidden tests that pass | Shows partial success |
| Skill activation accuracy | Skill events in the stream | Recall and wrong loads on labelled prompts, and whether the skill loaded in each outcome run |
| Token consumption | `modelUsage` in the final result | Input, cached, and output tokens. Includes subagents, which the `usage` field leaves out |
| Context overhead | First-request input tokens, compared between arms | Discovery cost. Activation and extra work are in the token total. See [Context cost](ARCHITECTURE.md#context-cost) |
| Latency | The runner's own clock, and `duration_api_ms` | Total time and time spent waiting for the API. Repeated requests are counted, because they make a run slower |
| Execution cost | `total_cost_usd` | An estimate made by Claude Code, not a bill |
| Cost per correct result | Total cost divided by total score | Combines quality and cost |
| Tool calls | Tool events in the stream, counted once per ID | Reported by tool |
| Test coverage | The runner, after the session | Share of lines that the project's own tests run. Only for tasks that name the files to measure |
| Protected files | The runner looks at them 20 times a second | Shows whether a session changed files that the user asked to leave alone, even if it restored them. Reported next to the score |
| Identity | Start-up event and answers in the stream | Model ID, Claude Code version, commit, platform, Node.js version, and seed |

A run that hits its budget or time limit scores 0. A run is repeated if it ends in a service error, is interrupted, or fails because of the runner. The results list every such attempt with its reason and cost. If a cost isn't known, the spending limit counts the most that the run could have cost.

## Controlled conditions

All conditions of a task use the same setup. The plugins are the only difference.

| Condition | How it is fixed |
| :- | :- |
| Claude Code version | One program file for all runs, with automatic updates off |
| Model | Full model ID passed with `--model`, never an alias |
| Effort | `--effort medium` for every model, which is Claude Code's default for all four |
| Environment | Only the variables listed in `benchmark/lib/session.mjs`. Nothing from the maintainer's shell is passed on, apart from the credential |
| User configuration | A new, empty configuration and home folder for each run, with automatic memory off |
| Permissions | One settings file and `--permission-mode dontAsk` for every run |
| MCP servers | None, with `--strict-mcp-config` |
| Tools | `Bash`, `Read`, `Edit`, `Write`, `Glob`, `Grep`, and `Skill`. No web tools and no subagents |
| Background commands | Off, because Claude Code would wait for a forgotten program after the work is done |
| Limits | The same budget and time limit for both arms of a task |
| Starting files | The same files, one commit, and the same uncommitted changes. Their hash is recorded |
| Order | Both arms of a pair run back to back, in random order from a published seed. Models take turns within a task |

After each pair, the runner compares the start-up events, tools, permissions, starting files, prompt, and limits. It stops if anything other than the plugin differs. It also stops if another model answers. In a rehearsal it can go further and compare the requests themselves: the system prompt, tool definitions, and settings must be identical, and the messages may differ only in lines about the plugin and in the count of protected folders, which includes the plugin's own.

`--bare` isn't used, because it skips skill discovery and limits Claude to the shell and file tools.

### Isolation

Each run gets its own folder, which is deleted afterwards. Only long-horizon tasks continue a session, and their conversation is stored in that folder too. When such a task starts a new session, everything in the folder except the project is emptied first. The folder that holds all sessions is closed, except for the parts that belong to the session itself.

- **File tools** can't read or write outside the workspace. Claude Code makes one exception, for the files of its own plugins.
- **Shell commands** run in Claude Code's sandbox. They have no network and can't see the credential, this repository, the home folder, shared temporary folders, other programs, graded copies, or an earlier conversation.
- **Hidden checks** stay in this repository. They run on a copy of the workspace after the session and all of its programs have ended.
- **Screenshots** are the one service from outside. A browser can't start inside the sandbox on macOS, so the workspace contains a small script that asks the runner for a picture. The runner's browser can load only the files of that workspace. Both arms have the same script.

Before any run, a scripted session tries to break out, such as by reading a hidden check through a link, asking for no sandbox, or leaving a program running. It also confirms that ordinary work is possible. If one of these checks fails, nothing starts.

**Hidden data is checked in four places,** because a leak would make every result worthless:

1. `npm test` compares all hidden files with the prompts and starting files of every task in the three tracks.
2. The scripted session tries to read the hidden checks, graded copies, and earlier conversations, with the file tools and with programs.
3. Before each run, the runner looks for lines of the checks and the reference solution in every folder that the session can open.
4. After each session, it looks for lines of the checks in everything that Claude's tools returned, except lines that the starting files contain too. If it finds some, the run doesn't count and the benchmark stops.

Claude Code's documentation says that the sandbox isn't a security boundary. It is enough to keep a cooperative model from seeing the checks, by accident or out of curiosity. Published runs of the full evaluation should also use a container.

## Running it

| Command | What it does | Cost |
| :- | :- | :- |
| `node benchmark/run.mjs` | Shows the plan, order, and estimate. Add `--commands` for every single command | Free |
| `node benchmark/run.mjs --mock` | Runs all 24 sessions with the real Claude Code and a simulated API on the same computer | Free |
| `node benchmark/run.mjs --paid --max-total-usd <n>` | Runs the pilot | Paid |

With `--set follow-up`, all of these are for the [follow-up](FOLLOW_UP.md) instead.

A paid run starts only if all of this is true: `approvedToRun` is `true` for this set in `benchmark/plan.json`, a spending limit is given, there are no uncommitted changes, and it isn't running in CI. Before each run, the runner checks that the limit can't be passed even if the run uses its whole budget. A stopped set continues with `--resume <folder>`.

It needs macOS, Linux, or WSL2, Node.js 22.15 or later, and Chrome, Chromium, or Edge. Linux also needs `bubblewrap` and `socat`, and Ubuntu needs an [AppArmor profile](https://code.claude.com/docs/en/sandbox-troubleshooting) for them. Node.js can't be unpacked directly into the home folder, because sessions can't read it. A paid run also needs a [sign-in](#sign-in).

#### Sign-in

On Linux and WSL2, `claude auth login` is enough. Every session has an empty configuration folder, [where Claude Code would look for the sign-in](https://code.claude.com/docs/en/authentication#credential-management), so the runner passes it on:

- It reads the sign-in before every run, and stops if the access token could expire during that run.
- It passes on only the access token, in a variable that the sandbox hides from shell commands. It never passes on or uses the refresh token, which works only once.
- The isolation check tries to read the variable and the file, and nothing starts if it can.
- If requests start to be billed as usage credits, it stops after that run.

`CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` is used instead if it is set. This was checked with Claude Code 2.1.356.

Results go to `benchmark/.runs/`, which Git ignores. Each folder contains `results.json`, a report page, the events of every session, and the final screenshots. Usernames, local paths, and the credential are removed.

## Pilot: 24 runs

| | |
| :- | :- |
| Models | All 4 |
| Arms | `baseline` and `toolkit` |
| Tasks | 1 each for `visual-polish`, `test-strength`, and `root-cause` |
| Trials | 1 |
| Total | 4 × 2 × 3 × 1 = **24 runs** |

| Task | Skill | What Claude gets | Score |
| :- | :- | :- | :- |
| [`invoice-discount`](../benchmark/tasks/invoice-discount) | `root-cause` | A small invoicing program. One customer gets a discount that belongs to another. The amount is close to a volume discount, which suggests a wrong explanation | 1 if 5 hidden tests and the project's own tests pass, otherwise 0 |
| [`parking-tests`](../benchmark/tasks/parking-tests) | `test-strength` | A parking fee calculator without tests, and uncommitted changes that must survive | Share of 15 hidden faults that the new tests catch. 0 if the tests fail on correct code |
| [`loans-page`](../benchmark/tasks/loans-page) | `visual-polish` | An unfinished library page with a second, empty state and a file of brand colours | Share of 8 rendered checks that pass at three widths. 0 if content is missing |

For every task, the starting files score 0 and the reference solution scores 1. For the first two, a tempting wrong answer also scores 0. `npm test` checks this.

**What it can show:** whether the runner, isolation, and hidden checks work, whether skills load in real tasks, and roughly what a run costs on each model.

**What it can't show:** whether the toolkit helps. One trial for each combination says nothing reliable about quality, so pilot scores are never used as evidence. `math-check` is left out because its tasks are the shortest and the simplest to grade.

The pilot was the first time any model ran these skills. If it leads to changes in a skill, its tasks become practice tasks and aren't scored later.

The maintainer approved it on 2026-12-23, with a limit of $25 in estimated cost.

### What the pilot showed

It ran on 2026-12-23. [Every run](RESULTS.md#controlled-every-run) · [Data](../benchmark/results/controlled/2026-12-23-pilot)

| Measured | Result |
| :- | :- |
| Finished runs | 24 of 24, without errors or repeats |
| Score | 1.00 in every run, with and without the toolkit |
| Expected skill loaded | 10 of 12. `test-strength` didn't load on Opus 5.5 and Sonnet 5.5 |
| Estimated cost | $5.09 for all runs. The plan expected $13.58 |
| Time | 17 minutes for all runs |

**What follows from it:** the runner, the isolation, and the grading work with real models, and the tasks are too easy for all four.

**What doesn't follow:** that the toolkit helps, that it does no harm, or that two models are equally good. If everything is solved, none of these can be seen. Differences in cost and time come from single runs. They can be chance.

**Checked afterwards:** all 24 results were graded again from the saved work, with the same scores. A second review of the recorded events, by another Claude session, came to the same measurements and found no access to hidden checks.

**To fix before the full evaluation:**

- Harder tasks, which plain Claude Code sometimes fails. The six of the [follow-up](FOLLOW_UP.md#what-it-showed) weren't hard enough either. The hidden checks also missed real differences: a badge that sticks out of its card, and two reports that left out four other invoices with wrong due dates.
- Compare costs as if the cache had been empty. The second run of a pair reused a part of what the first one had paid for. The results page now does this.
- `test-strength` needs a description that also loads it on the 5.5 models. The follow-up still used the skills of the pilot.
- `math-check` loaded in neither of the two follow-up sessions with a task for it. The reason isn't known yet.

## Follow-up: 24 runs

**Finished, with a ceiling effect again:** [all 24 runs](RESULTS.md#controlled-follow-up) scored 1.00. The full evaluation needs much harder tasks before it makes sense.

Six harder tasks on Opus 5.6 and Sonnet 5.6, each with and without the toolkit. Two of them fit none of our skills, to show unnecessary activation. The tasks, the order, the criteria, and the estimated cost were fixed before the first run and have [their own page](FOLLOW_UP.md).

## Full evaluation: not approved

| Part | For one model |
| :- | -: |
| Four skills: 4 × 20 tasks × 5 trials × 2 arms | 800 |
| Unrelated work: 10 tasks × 3 trials × 2 arms | 60 |
| Compatibility: 3 projects × 3 trials, `toolkit` only | 9 |
| **Outcome runs** | **869** |
| **Loading runs:** 4 skills × 40 prompts × 3 trials (short) | **480** |

| Stage | Outcome runs | Loading runs |
| :- | -: | -: |
| A: Opus 5.6 and Sonnet 5.6 | 1,738 | 960 |
| B: Opus 5.5 and Sonnet 5.5 | 1,738 | 960 |
| Both | 3,476 | 1,920 |

Each stage needs the maintainer's explicit approval, with a spending limit based on the pilot. With 3 trials instead of 5, the outcome runs drop from 869 to 549 for each model and the margin of error grows from about ±12 to ±15 points for each skill.

## Sample size

A small benchmark can only detect large effects. This simulation shows how often a real improvement would be detected for one skill on one model, assuming pass or fail tasks and an average baseline of 60%.

| Tasks | Trials for each arm | Typical margin of error | Detects +10 points | Detects +15 points | Detects +20 points |
| -: | -: | -: | -: | -: | -: |
| 10 | 3 | ±20 points | 17% | 34% | 43% |
| 20 | 3 | ±15 points | 23% | 47% | 68% |
| 20 | 5 | ±12 points | 41% | 60% | 83% |
| 20 | 10 | ±9 points | 53% | 87% | 96% |
| 40 | 5 | ±8 points | 55% | 86% | 98% |

These are planning numbers from a simulation, not measurements of Claude. Baseline success for each task was drawn from Beta(2, 1.33), and the effect varied between tasks with a standard deviation of 10 points. Each row used 400 simulated benchmarks, so percentages are accurate to about ±5 points. They don't include the correction for testing several skills, which lowers them. The script will be added before the full evaluation.

## Analysis

- **Unit:** the task. Trials are averaged within a task first, because repeated trials of one task aren't independent.
- **Comparison:** `toolkit` minus `baseline` for each task, then the mean, with a 95% interval from resampling tasks.
- **Cost, tokens, and latency:** the ratio between arms for each task, combined as a geometric mean with the same kind of interval.
- **Models:** each model is analysed separately. Results are never averaged across models.
- **Several tests at once:** a stage tests 8 combinations of skill and model. Holm's method adjusts for this, because otherwise some would pass by chance.
- **Reporting:** every task, metric, skill, and model that was tested, including those that failed.

### Rule for keeping a skill

These rules are fixed before the first scored run.

| Outcome on one model | Condition |
| :- | :- |
| Benefit | The adjusted interval for the score is entirely above zero, cost per correct result is at most 1.25 times the baseline, and loading targets are met |
| No benefit | The mean is zero or lower, or the whole interval is below +10 points |
| Unclear | Anything else. Extend once to 40 tasks, with approval. If it is still unclear, count it as no benefit |

A skill stays in the release if it shows a benefit on at least one model and doesn't lower the mean score by more than 5 points on any other tested model. The documentation then names the models where the benefit was shown.

Loading targets, on prompts that weren't used for tuning: recall of at least 80%, and wrong loads on at most 5% of near misses. Each skill has 20 prompts that should load it and 20 near misses. One mistake in 20 is already 5%, so these are rough gates and not precise estimates.

## Secondary comparison: Sonnet with the toolkit and plain Opus

This compares Sonnet 5.6 in the `toolkit` arm with Opus 5.6 in the `baseline` arm. It uses the Stage A runs, so it adds no cost.

| Result | Condition for the difference, Sonnet with toolkit minus plain Opus |
| :- | :- |
| Outperforms | The 95% interval is entirely above zero |
| Approaches | The 95% interval is entirely above −10 points |
| Not shown | Anything else |

**How it is reported**

- All four combinations of the two models and two arms appear together. Showing only the headline pair would hide whether the toolkit helps Opus just as much.
- The toolkit gets credit only if Sonnet with the toolkit also beats plain Sonnet. If plain Sonnet already matches Opus, that is a finding about the models.
- Score, cost per correct result, and latency are shown side by side, because the practical question is whether a cheaper setup is good enough.
- The combined result over all 80 tasks is the main one. Results for each skill answer the "specific tasks" part of the question, but they are exploratory.

**What it can detect**

| True difference | Shows "approaches": one skill, 20 tasks | Shows "approaches": all 80 tasks | Shows "outperforms": all 80 tasks |
| -: | -: | -: | -: |
| −5 points | 14% | 19% | 0% |
| 0 points | 25% | 74% | 2% |
| +5 points | 53% | 97% | 19% |
| +10 points | 71% | 100% | 59% |

These also come from a simulation, with 5 trials and a standard deviation of 20 points between tasks. For a single skill, "not shown" is the most likely answer even if the two setups are equally good. It doesn't mean that Sonnet is worse.

**Limits:** the same effort name doesn't stand for the same amount of thinking on two models. This compares two setups at Claude Code's default effort, and isn't a general ranking of the models.

## Publishing results

```bash
node scripts/results.mjs --publish <folder> --name <short-name>
```

This accepts only a finished paid run, checks it for private data, and copies it to `benchmark/results/controlled/<date>-<name>/` or `benchmark/results/long-horizon/<date>-<name>/`:

- `results.json`, with versions, commits, model IDs, effort level, seed, and the measurements of every run, including repeated ones
- `report.html`
- `work/`, with the changes that Claude made in each run

It then writes the [results page](RESULTS.md) and the charts from the published files. `npm run check` fails if they don't match, so nobody can edit a figure by hand. The events of the sessions aren't published, because they are too large to check for private data.

[Community results](COMMUNITY_BENCHMARK.md) stay in `community-benchmarks/`. Only those whose [scores were confirmed](COMMUNITY_BENCHMARK.md#how-a-result-is-verified) appear on the results page, in their own section.

## Limitations

- Results apply only to the tested models, effort level, version, and tasks.
- Small, self-contained tasks don't represent long work in large codebases. The long-horizon track helps a little, with two projects.
- The tasks are written by the same people who write the skills, which can favour the skills.
- The hidden checks are public in this repository. Sessions can't open them, but a future model could have seen them in training.
- The page checks don't notice elements that stick out of their container, and they misjudge text on gradients.
- In `loans-page`, the project has its own screenshot script. The pilot therefore doesn't test the browser commands in `visual-polish`.
- Rendered checks measure flaws, not beauty, and a few people choosing between screenshots don't represent every taste.
- Public tasks can end up in training data. Results should record the date, and tasks need replacing over time.
- `claude -p` runs without a person and may behave differently from an interactive session. Anthropic notes that Sonnet 5.5 is more likely to stop and check in during long tasks at `medium`, which would end such a run early.
- Cost is estimated by Claude Code and can differ from the bill.
- The set of unrelated tasks is small, so it can reveal serious harm but can't rule out a small loss.
- Service load affects latency, so it is the least reliable metric here.
- A surprising result should be repeated on new tasks before it is advertised.
