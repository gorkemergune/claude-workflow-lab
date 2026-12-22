<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wordmark-dark.svg">
  <img src="docs/assets/wordmark-light.svg" width="354" alt="Claude Workflow Lab">
</picture>

Six skills that make Claude Code check its own work, and a benchmark that decides which of them stay.

**Early development.** The skills haven't been evaluated yet, so there are no performance claims here.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/assets/demo-dark-still.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-light-still.svg">
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/demo-dark.svg">
  <img src="docs/assets/demo-light.svg" width="384" alt="Simulated demo. One command installs the plugin. A request for a test loads the test-strength skill by itself. The skill breaks a copy of the code, where the new test fails, and the test passes in the unchanged project.">
</picture>

*Simulated session. The text is scripted and isn't output from a model.*

## Install

```bash
claude plugin install workflow-lab --marketplace gorkemergune/claude-workflow-lab
```

This needs Claude Code 2.1.352 or later. There is no release yet, so you get the current development version. To remove it, run `claude plugin uninstall workflow-lab@workflow-lab`.

## Skills

Four skills load by themselves when a request fits.

| Skill | What it does |
| :- | :- |
| `visual-polish` | Renders a page, looks at it, and fixes what looks wrong |
| `test-strength` | Breaks a copy of the code to confirm that tests can fail |
| `root-cause` | Proves the cause of a bug before changing code |
| `math-check` | Calculates with a tool and confirms by a second method |

Two start only when you ask.

| Command | What it does |
| :- | :- |
| `/workflow-lab:task-brief` | Turns a request into a goal with checks that pass or fail |
| `/workflow-lab:handoff` | Writes a short, verified note for a new session |

## How a skill earns its place

The empty box in the logo is the current status: no skill has shown a benefit yet.

The same model does the same tasks with and without the skills, and hidden checks score the results. A skill without a measured benefit is removed. The results are published either way. [Read the benchmark design](docs/BENCHMARK.md).

## What it changes

- **Your files and settings:** the plugin contains only Markdown. It never edits `CLAUDE.md`, permissions, or the model. Claude Code itself [records the plugin in your settings](docs/ARCHITECTURE.md#what-installing-changes).
- **Your context:** about 290 tokens in every session. A skill's instructions, up to 1,500 tokens, load only when it is used, and the checks it leads to [use more](docs/ARCHITECTURE.md#context-cost).

## Development

You need Node.js 22 or later and no packages. None of these commands calls a model.

```bash
npm run check            # repository rules
npm test                 # unit tests
npm run check:claude     # validates and installs the plugin in a temporary folder
npm run check:benchmark  # rehearses the benchmark with a simulated API
```

[Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Research](docs/RESEARCH.md) · [Requirements](docs/PRD.md) · [Roadmap](docs/ROADMAP.md) · [Changelog](CHANGELOG.md)

## License

[Apache-2.0](LICENSE). This is an independent project. It isn't made or endorsed by Anthropic, which owns Claude and Claude Code.
