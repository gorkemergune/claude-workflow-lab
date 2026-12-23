# Instructions for coding agents

Claude Workflow Lab is a set of Claude Code skills and a benchmark for them. Read `docs/ARCHITECTURE.md` before changing the structure.

## Current stage

M1 and M2 in `docs/ROADMAP.md` are built, and so are the runner and the tasks of all three benchmark tracks: controlled (`benchmark/run.mjs`), long-horizon (`benchmark/long-horizon.mjs`), and community (`benchmark/community.mjs`). The 24-run pilot is finished and published. So is its 24-run follow-up (`docs/FOLLOW_UP.md`), and both had a ceiling effect. The four runs of phase 1 of the long-horizon track (`docs/LONG_HORIZON.md`) are finished too, and their results stay closed until the blind review is complete. The next step is that review. Phase 2 is not approved. Start a milestone only after the maintainer approves it, and update this section when one is finished.

## Commands

Run the first four before saying that a change is finished, and the last one too if you changed the runner, a topic, or a long-horizon task. They are free and need no packages.

```bash
npm run check            # repository rules
npm test                 # unit tests, including the graders of the benchmark tasks
npm run check:claude     # validation and an install test in a temporary folder
npm run check:benchmark  # all 48 sessions of the pilot and the follow-up with a simulated API
npm run check:tracks     # two community topics and two long-horizon runs, simulated
```

## Rules

- **Spending:** `claude -p`, `claude plugin eval`, and `--paid` in any benchmark script use a paid account. Ask before every use. The approved pilot, follow-up, and `metering` runs are finished, so nothing more is approved: not `helpdesk`, not the full evaluation, not the loading test, and no second pilot. Never run a model on the maintainer's Mac: paid long-horizon runs belong on the Windows desktop.
- **Publishing:** don't commit, push, tag, or release without the maintainer's approval.
- **Evidence:** never write a performance claim without a link to a result in `benchmark/results/`. Never combine tracks or models in one figure. Community results don't count as evidence for a skill, and are shown only in their own section. Never fill in example numbers, not even in a chart. Label figures from Anthropic as Anthropic's.
- **Models:** make no claim about a model that hasn't been tested. Fable models are out of scope. Change the model list only in `benchmark/plan.json`, and keep model names out of skills.
- **Dependencies:** no packages. Scripts use only what Node.js includes.
- **Personal data:** remove usernames, local paths, and credentials from committed files.

## Writing skills

- The plugin may contain only Markdown. `scripts/lib/limits.mjs` holds the limits and the allowed fields.
- 300 tokens is the limit for the names and descriptions of all automatic skills together. A skill's body has its own limit of 1,500 tokens. The names and descriptions already use about 288, so a longer description needs a shorter one elsewhere.
- Give each automatic skill at least 5 "load" and 5 "skip" prompts in `benchmark/loading-prompts.json`.
- Run any command that a skill recommends before adding it.
- Ask for evidence, such as a command and its output. Asking Claude to write out its reasoning can cause a refusal.
- Check the tables of built-in features and other plugins in `docs/RESEARCH.md` before proposing a skill.

- Never edit a skill in `plugins/` that has published results (`benchmark/skill-versions.json`). Put changes in `skill-candidates/<version>/`, mark them as untested, and explain them in `docs/SKILL_VERSIONS.md`.
- The requests in `benchmark/loading-test.json` are for testing only. Don't tune a description with them.

## Benchmark tasks

These rules apply to `benchmark/tasks`, `benchmark/long-horizon`, and `community-benchmarks/topics`.

- A session must never see `hidden/`, a skill's name, or the word "benchmark". `npm run check` looks for the last two.
- Tasks are realistic software projects. They need no special hardware, no packages, and no network.
- Every hidden check follows from the prompt or a file in `workspace/`. Check for behaviour, never for one way of writing the code.
- The names of hidden checks have a meaning. `keep: ` worked before, and `must: ` can't be missing, such as rejecting forged payments. If one of them fails, the score is 0. `skill: ` is reported but not scored. In long-horizon tasks, `3: ` was asked for by stage 3.
- The starting files must score 0 and `hidden/solution` must score 1. `npm test` checks both, for every stage of a long-horizon task.
- The tasks and criteria of the follow-up are fixed once its first paid run starts. After that, change them only as `docs/FOLLOW_UP.md` allows.
- Keep at least two topics, and two tasks of the follow-up, that fit none of our skills (`"skill": null`). They measure unnecessary activation and overhead, so don't add a request to them that one of our skills covers.
- In long-horizon tasks, `"brief"` and `"handoff"` add the requests from `benchmark/lib/steps.mjs`. The text must stay the same in every condition.
- The order, limits, measures, and rubric of the long-horizon track are fixed once its first paid run starts. During a paid run and until its blind review is finished, don't tell the maintainer how a condition did.
- Third-party skills need a fixed version and hash in `benchmark/third-party.json`, and the same facts in `docs/THIRD_PARTY.md`.
- A grader never imports the project's code into its own process. Use `runChecks` and `startServer` in `benchmark/lib/grading.mjs`.
- Hidden data must not reach a session. `benchmark/lib/leaks.mjs` looks for it before and after every session.
- A long run may continue only from a stage that starts a new session.
- If you change isolation, add a way to break it to `isolationProbes` in `benchmark/lib/scripted.mjs`.

## Community topics

- The projects contain bugs and gaps on purpose. Don't fix them in `workspace/`, and don't hint at them there or in a topic's `README.md`.
- Confirm every expected value in a hidden check by a calculation of your own before adding or changing it.
- Keep `docs/COMMUNITY_BENCHMARK.md` simple enough to follow without other documents.
- Never add a line to `verified.json` without running `node benchmark/community.mjs --verify`. It runs code from strangers, so not on the maintainer's computer.

## Results

- `docs/RESULTS.md`, the block between the `results` comments in `README.md`, and `docs/assets/results-*.svg` are written by `node scripts/results.mjs`. Never edit them by hand.

## Images

- `node scripts/demo.mjs` records the demo from the page in `scripts/demo/`. Edit the page and record it again, never the GIF files. `npm test` notices images that are out of date.
- The demo is simulated and must say so in every frame. It must not show plain Claude Code failing, or any numbers. The empty box `[ ]` in the logo means that no benefit has been shown. Fill it only with a published result.

## Names that are easy to get wrong

- The project is "Claude Workflow Lab", but the plugin ID is `workflow-lab`. IDs that start with `claude-` are rejected.
- The benchmark arms are called `baseline` and `toolkit`.

## Documentation

- Write in English, in plain language.
- The skill list, limits, models, and run counts appear in several documents. When one changes, search for the old value and update every copy.
- Cite the official page for any statement about Claude Code, with the version it was checked on.
