# Instructions for coding agents

Claude Workflow Lab is a set of Claude Code skills and a benchmark for them. Read `docs/ARCHITECTURE.md` before changing the structure.

## Current stage

M1 and M2 in `docs/ROADMAP.md` are built, and so is the benchmark runner of M3. The paid pilot hasn't started, so no model has run the skills yet. Start a milestone only after the maintainer approves it, and update this section when one is finished.

## Commands

Run all four before saying that a change is finished. They are free and need no packages.

```bash
npm run check            # repository rules
npm test                 # unit tests, including the graders of the benchmark tasks
npm run check:claude     # validation and an install test in a temporary folder
npm run check:benchmark  # all 24 benchmark sessions with a simulated API
```

## Rules

- **Spending:** `claude -p`, `claude plugin eval`, and `benchmark/run.mjs --paid` use a paid account. Ask before every use. Only the size of the 24-run pilot is approved, not its start. The full evaluation isn't approved.
- **Publishing:** don't commit, push, tag, or release without the maintainer's approval.
- **Evidence:** never write a performance claim without a link to a result in `benchmark/results/`. Files in `community-benchmarks/` don't count as evidence. Don't average, rank, or quote them, and never fill in example numbers. Label figures from Anthropic as Anthropic's.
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

## Benchmark tasks

- A session must never see `hidden/`, a skill's name, or the word "benchmark". `npm run check` looks for the last two.
- The starting files must score 0 and `hidden/solution` must score 1. `npm test` checks both.
- If you change isolation, add a way to break it to `isolationProbes` in `benchmark/lib/scripted.mjs`.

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
