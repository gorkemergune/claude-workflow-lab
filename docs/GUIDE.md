# Using Claude Workflow Lab

[Install the plugin](../README.md#get-started) with Claude Code 2.1.352 or later. There's no release yet, so the install command gets the development version.

## Ask as usual

Start `claude` in your project. A skill is a set of instructions. Claude Code loads one of these four skills when your request matches its description. You can also name it directly, as in `/workflow-lab:visual-polish`.

| Try asking | Skill | What it asks Claude to do |
| --- | --- | --- |
| Test free shipping at $50. | [test-strength](../plugins/workflow-lab/skills/test-strength/SKILL.md) | Run the test, then break a copy of the code to see if the test fails there. |
| Fix the layout on small screens. | [visual-polish](../plugins/workflow-lab/skills/visual-polish/SKILL.md) | Render the page, inspect it, fix what looks wrong and look again. |
| Find out why this test fails. | [root-cause](../plugins/workflow-lab/skills/root-cause/SKILL.md) | Reproduce the failure and prove the cause before changing code. |
| Check the interest calculation. | [math-check](../plugins/workflow-lab/skills/math-check/SKILL.md) | Calculate with a tool and check the answer a second way. |

For visual checks, use Chrome, Chromium, Edge or a project with Playwright. Without a browser, [visual-polish reviews the code only](ARCHITECTURE.md#what-visual-polish-covers).

## Start a skill by command

- Type `/workflow-lab:task-brief` followed by your request. The skill turns it into a goal with limits and checks that pass or fail.
- `/workflow-lab:handoff` prints a short, verified note for a new session. Add a file path to save it there.

## What changes

The plugin contains only Markdown. Installing it leaves `CLAUDE.md`, permissions, model and effort level alone. Claude Code [records the plugin and marketplace](ARCHITECTURE.md#what-installing-changes) in your settings. The skill descriptions, instructions and extra checks [use context](ARCHITECTURE.md#context-cost).

Uninstalling removes only the plugin entry. Run the second command to [remove the marketplace](https://code.claude.com/docs/en/plugins/install#manage-marketplaces) too.

```bash
claude plugin uninstall workflow-lab@workflow-lab
claude plugin marketplace remove workflow-lab
```

Empty settings keys may remain.

The empty brackets in the logo mean no skill has shown a [measured benefit](BENCHMARK.md#rule-for-keeping-a-skill) yet.

See Anthropic's [skills](https://code.claude.com/docs/en/skills) and [plugins](https://code.claude.com/docs/en/plugins) documentation. The project [checked Claude Code 2.1.352 and 2.1.355](RESEARCH.md).
