# Workflow Lab

Workflow skills for Claude Code that cover debugging, testing, calculations, and visual quality. Claude loads a skill by itself when a request matches it.

> **Not released.** The plugin has no skills yet, so installing it adds nothing. No performance results exist for any model.

## Install

After the first release:

```text
/plugin install workflow-lab --marketplace gorkemergune/claude-workflow-lab
```

It needs Claude Code 2.1.352 or later and nothing else.

## What it changes on your machine

The plugin contains only Markdown files. It has no hooks, scripts, MCP servers, or settings, and it never edits your `CLAUDE.md`, permissions, model, or effort level.

Claude Code itself records every installed plugin in your settings file, under `enabledPlugins` and `extraKnownMarketplaces`. Your other settings keep their values.

## Remove

```text
/plugin uninstall workflow-lab@workflow-lab
/plugin marketplace remove workflow-lab
```

Licensed under Apache-2.0. This is an independent project, not made or endorsed by Anthropic.
