# Claude Workflow Lab

A small toolkit of skills for [Claude Code](https://code.claude.com/docs/en/overview), and a benchmark that decides which of them are worth keeping.

> **Status: early development.** The six skills are written but haven't been tested with a model. There is no release and there are no performance results.

## Why

Claude Code already handles most general work well. Extra instructions use context, and few shared skills come with evidence that they help. This project works differently:

- **It skips what is built in.** There are no copies of `/code-review`, plan mode, `/goal`, `/design`, or `/deep-research`.
- **Every skill has to prove itself.** A skill that shows no measured benefit is removed, and the result is still published.
- **It stays out of the way.** It contains only Markdown, and never changes your `CLAUDE.md`, model, effort level, or permissions.
- **It needs nothing else.** No packages, MCP servers, accounts, or outside services.

## Skills

| Skill | Starts | Purpose |
| :- | :- | :- |
| `visual-polish` | Automatically | Render a page, look at it, and fix what looks wrong |
| `test-strength` | Automatically | Confirm that new tests fail when the code is wrong |
| `root-cause` | Automatically | Prove the cause of a bug before changing code |
| `math-check` | Automatically | Calculate with a tool and confirm by a second method |
| `task-brief` | When you ask | Turn a request into a goal with a check that passes or fails |
| `handoff` | When you ask | Write a short, verified note to carry into a new session |

**Context use:** the names and descriptions of the automatic skills use about 290 tokens in every session, with a limit of 300. A skill's instructions, up to 1,500 tokens, load only when it is needed. The work a skill leads to uses more, and the benchmark measures that. See [Context cost](docs/ARCHITECTURE.md#context-cost).

## Models

The first evaluation covers Claude Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5, each with and without the toolkit. None has been tested yet. The skills don't depend on a model, but this project makes no claims about models it hasn't tested, including Claude Fable.

## Installation

After the first release, with Claude Code 2.1.352 or later:

```text
/plugin install workflow-lab --marketplace gorkemergune/claude-workflow-lab
```

To try the skills before that, clone this repository and run `claude --plugin-dir plugins/workflow-lab`, or copy single skill folders into your project's `.claude/skills/` folder.

Claude Code records installed plugins in your settings file. Your existing settings keep their values. [What installing changes](docs/ARCHITECTURE.md#what-installing-changes) has the details.

## Development

The checks need Node.js 22 or later and no packages. None of them calls a model.

```bash
npm run check          # repository rules
npm test               # tests for those rules
npm run check:claude   # validation and an install test, needs Claude Code
```

## Documentation

| Document | Contents |
| :- | :- |
| [Product requirements](docs/PRD.md) | Users, scope, MVP, and acceptance criteria |
| [Architecture](docs/ARCHITECTURE.md) | Structure, context cost, decisions, testing, and risks |
| [Research](docs/RESEARCH.md) | What the official documentation says and what is already built in |
| [Benchmark](docs/BENCHMARK.md) | How benefit will be measured, and the limits of that |
| [Roadmap](docs/ROADMAP.md) | Milestones |
| [Contributing](CONTRIBUTING.md) | How to propose a change or a skill |
| [Changelog](CHANGELOG.md) | What changed |

## License

[Apache-2.0](LICENSE)

This is an independent project. It isn't made or endorsed by Anthropic. Claude and Claude Code are products of Anthropic.
