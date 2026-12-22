# Workflow Lab

Workflow skills for Claude Code that cover debugging, testing, calculations, and visual quality. Claude loads a skill by itself when a request matches it.

> **Not released.** The skills are written but haven't been tested with a model. No performance results exist.

## Skills

| Skill | Starts | What it does |
| :- | :- | :- |
| `visual-polish` | Automatically | Renders a page, looks at the screenshots, and fixes what is wrong |
| `test-strength` | Automatically | Breaks the code on purpose to confirm that tests can fail |
| `root-cause` | Automatically | Proves the cause of a bug before changing code |
| `math-check` | Automatically | Calculates with a tool and confirms by a second method |
| `task-brief` | `/workflow-lab:task-brief [request]` | Writes a goal, limits, and checks that pass or fail |
| `handoff` | `/workflow-lab:handoff [file path]` | Writes a verified note for a new session |

You can also start the automatic skills yourself, for example with `/workflow-lab:visual-polish`.

## Install

After the first release:

```text
/plugin install workflow-lab --marketplace gorkemergune/claude-workflow-lab
```

It needs Claude Code 2.1.352 or later. `visual-polish` gives the best results with Chrome, Chromium, or Edge installed, or with Playwright in the project.

## What it changes on your machine

The plugin contains only Markdown files. It has no hooks, scripts, MCP servers, or settings, and it never edits your `CLAUDE.md`, permissions, model, or effort level.

Claude Code itself records every installed plugin in your settings file, under `enabledPlugins` and `extraKnownMarketplaces`. Your other settings keep their values.

## Remove

```text
/plugin uninstall workflow-lab@workflow-lab
/plugin marketplace remove workflow-lab
```

Licensed under Apache-2.0. This is an independent project, not made or endorsed by Anthropic.
