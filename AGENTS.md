# Instructions for coding agents

Claude Workflow Lab is a set of Claude Code skills and a benchmark for them. Read `docs/ARCHITECTURE.md` before changing the structure.

## Current stage

M1 and M2 in `docs/ROADMAP.md` are built. No model has run the skills yet, and the benchmark runner (M3) doesn't exist. Start a milestone only after the maintainer approves it, and update this section when one is finished.

## Commands

Run all three before saying that a change is finished. They are free and need no packages.

```bash
npm run check          # repository rules
npm test               # tests for those rules
npm run check:claude   # validation and an install test in a temporary folder
```

## Rules

- **Spending:** `claude -p`, `claude plugin eval`, and `benchmark/run.mjs` use a paid account. Ask before every use. Only the size of the 24-run pilot is approved, not its start. The full evaluation isn't approved.
- **Publishing:** don't commit, push, tag, or release without the maintainer's approval.
- **Evidence:** never write a performance claim without a link to a result in `benchmark/results/`. Label figures from Anthropic as Anthropic's.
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

## Names that are easy to get wrong

- The project is "Claude Workflow Lab", but the plugin ID is `workflow-lab`. IDs that start with `claude-` are rejected.
- The benchmark arms are called `baseline` and `toolkit`.

## Documentation

- Write in English, in plain language.
- The skill list, limits, models, and run counts appear in several documents. When one changes, search for the old value and update every copy.
- Cite the official page for any statement about Claude Code, with the version it was checked on.
