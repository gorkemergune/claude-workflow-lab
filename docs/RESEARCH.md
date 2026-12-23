# Research

What the official documentation says, what Claude Code already does, and what that leaves for this project to build.

- **Read on:** 2026-12-22
- **Checked against:** Claude Code 2.1.352 and 2.1.355 on macOS
- **Models in scope:** Claude Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5. See [Models in the first evaluation](#models-in-the-first-evaluation)
- **Not done yet:** no evals, benchmarks, or model runs. Every performance figure on this page was reported by Anthropic for its own tests and is marked as such.

Numbers in brackets, such as [1], refer to [Sources](#sources).

## Conclusions

1. **Prompt text from the model guides does not belong in this toolkit.** The Opus 5.6 guide says its patterns are for applications that call the API directly, and that Claude Code users don't need to add them [1].
2. **Most generic workflows already exist.** Review, cleanup, verification, planning, web research, goal tracking, and context inspection are built in. Repeating them would add tokens without adding ability.
3. **The best-supported advice is to give Claude a check it can run** [9]. The skills proposed here are built around a check that passes or fails, not around general advice.
4. **Skills are the right default format.** Only the name and description load at the start of a session. The body loads when the skill is used [2].
5. **There is no documented way to switch off a single hook inside a plugin.** Users can disable the whole plugin or all hooks. Optional hooks therefore need their own plugin.
6. **Claude Code ships an evaluation tool** [10]. It covers skill evals well, but it can't run hidden tests or measure project-level setup. A small extra runner is needed for those two jobs only.
7. **Installing any plugin adds a record to the user's settings.** Claude Code does this itself. Existing settings keep their values.

## API guidance and Claude Code features

The model guides and the effort page describe the Messages API. Several of their settings have no equivalent that a plugin should touch.

| Topic | In the API | In Claude Code | Decision for this project |
| :- | :- | :- | :- |
| Effort | `output_config.effort` on each request [8] | `/effort`, `--effort`, settings, or `CLAUDE_CODE_EFFORT_LEVEL` [11] | Never set it. A skill's `effort` field overrides the user's session level for the rest of the turn |
| Model choice | `model` on each request | `/model`, `--model`, settings | Never set it in a skill |
| Output limit and streaming | `max_tokens`, streaming | Managed by Claude Code | Out of scope |
| Prompt caching | Cache duration and breakpoints | Managed by Claude Code | Avoid designs that change the system prompt during a session |
| Compaction | Request parameters | Automatic, plus `/compact` and `/autocompact` | Put key skill instructions first, because only the start of a skill survives compaction |
| Progress updates | `thinking.display` and prompt text | Built into the interface | Out of scope |
| Refusal handling | `stop_reason` | Shown in the session | Avoid wording known to trigger refusals |
| Tool loading | Tool definitions in the request | Tool search defers MCP tools by default [7] | Ship no MCP server |

## Findings by source

### Prompting guide for Claude Opus 5.6 [1]

The page is still useful as a description of how the model behaves. These points affect the design:

- **Numbers:** when asked for only a number at low or medium effort, the model occasionally skips steps and miscalculates. The guide recommends working the calculation out in thinking or with a tool. This supports the `math-check` skill.
- **Research:** the model can read more than a task needs. Anthropic reports 10–33% lower cost on document and research tasks with focusing text, with slightly lower scores on web research and workflow evaluations. It does not recommend that text for coding.
- **Visual work:** output stays simple unless the prompt asks for more. Anthropic reports that even a simple prompt made a large difference, with 15–40% more output tokens. `visual-polish` therefore has to beat a one-line request, not only the default.
- **Extra instructions have side effects:** for example, text that discourages check-ins also made the model less likely to follow some other instructions. Every added instruction needs its own measurement.
- **Reasoning in the response:** asking the model to write out its reasoning can trigger a refusal. Skills here ask for evidence, such as a command and its output, and never for a chain of thought.
- **Mathematics:** some mathematical research can be refused as cryptanalysis. This is a documented limit of `math-check`.

### Models in the first evaluation

Anthropic's guides describe these differences [1] [23] [24] [25]. They are reasons to test each model separately, and none of them has been checked by this project.

| Model | Documented behaviour | What it could mean here |
| :- | :- | :- |
| Opus 5.6 | Keeps visual work simple unless asked. Can miscalculate when asked for only a number at low or medium effort | More room for `visual-polish` and `math-check` to help |
| Opus 5.5 | Falls back on a few default styles for web pages. Advice such as "avoid a generic look" mostly swaps one default for another, while naming specific patterns works better | `visual-polish` should point at what is visible in the screenshot, not give general advice |
| Sonnet 5.6 | Checks its work less at lower effort. Follows formatting instructions very closely. Cost about 10% more than Sonnet 5.5 at default levels in Claude Code, in Anthropic's tests | Skills that add a check may help more. Strict wording can do more than intended |
| Sonnet 5.5 | At low and medium effort, more likely to stop and check in during long tasks. Tends to add tests and documents nobody asked for | Unattended runs can end early. Extra files must not count as success or failure by themselves |

Limits that affect the skills on more than one model:

- Asking for written reasoning can be refused. The guides for all four models say so.
- Some harmless mathematical research can be refused as cryptanalysis. The guides for both Opus models describe this, which limits `math-check`.
- The same effort name stands for a different amount of thinking on each model [8].

**Not in scope:** Claude Fable models, because the maintainer has no access to them. This project makes no claim about models it hasn't tested.

### Effort [8] [11]

- The API levels are `low`, `medium`, `high`, `xhigh`, and `max`. The scale is calibrated for each model, so the same word doesn't mean the same amount of work on two models.
- Claude Code's default is `medium` for all four models in scope. On the API, Sonnet 5.5 defaults to `high` instead.
- Claude Code uses the first value it finds in this order: `CLAUDE_CODE_EFFORT_LEVEL`, the level picked in the session, `--effort`, settings, then the model's default.
- A benchmark must set effort explicitly in both arms and make sure the environment variable is unset, because the variable overrides the flag.

### Skills [2] [12]

- Descriptions share a listing budget of about 1% of the context window. The least-used descriptions are dropped first when it overflows.
- A skill body stays in the conversation once loaded. After compaction, Claude Code restores the first 5,000 tokens of each used skill, up to 25,000 tokens in total.
- `disable-model-invocation: true` keeps a skill out of the listing. It costs nothing until the user types its command.
- Plugin skills are namespaced, as in `/workflow-lab:root-cause`, so they don't collide with other skills.
- A skill copied into `.claude/skills/` has no namespace. A project skill named `verify` or `simplify` would replace the built-in one, so those names are banned here.
- The authoring guide assumes Claude is already capable and asks authors to justify each paragraph's token cost [12]. It also recommends writing evaluations before the skill, and testing on every model you plan to support.

### Plugins [3] [13] [14]

- Plugin names that start with `claude-` are reserved. The project can be called Claude Workflow Lab, but the plugin ID can't be `claude-workflow-lab`. It will be `workflow-lab`.
- A `CLAUDE.md` file at a plugin's root isn't loaded. The plugin lives in a subfolder so that this repository can have its own `CLAUDE.md`.
- Plugin options are stored in user settings, or in managed settings for an organization. They can't hold a value that differs by project.
- A repository can list a plugin under `enabledPlugins`, but each person still has to install it unless they use one of a few documented exceptions [15].
- Installing a plugin adds entries to `enabledPlugins` and `extraKnownMarketplaces` in the user's `settings.json`. In a local test, the model, permissions, and other settings kept their values, but the file was reordered. Uninstalling left both keys in place, empty.
- Versions come from the manifest first. If `version` stays the same, users keep their cached copy however many commits are pushed.

### Hooks and mods [4] [16]

The optional hook is deferred until after the first evaluation. These findings are kept for that decision.

Claude Code has two kinds of hooks:

| | Settings hook | Mod |
| :- | :- | :- |
| What it is | A command, HTTP request, or prompt | JavaScript that runs inside Claude Code |
| Needs Node.js on the user's machine | Yes, if the script is JavaScript | No |
| Automated tests | Written by the author | `claude plugin test`, with no session or sign-in |
| Can list what it does before install | No | Yes, `claude plugin validate` prints its events and calls |
| Main limit | Needs a runtime that works on every platform | `Stop` handlers in a user-installed mod don't run where an organization guard loads |

- The guard loads for sessions signed in to a Team or Enterprise plan, and on machines with managed settings [17].
- Both kinds run with the user's full permissions. Neither is sandboxed.
- A hook costs no context unless it returns text.
- Installing Claude Code doesn't guarantee Node.js. The installed program is a native binary that doesn't use Node [18].

### Settings [6]

- Order, highest first: managed, command line, project local, shared project, user. Lists such as permission rules merge instead of replacing each other.
- A toolkit that writes to these files would mix its own choices with the user's. This one contains nothing that could.

### Features overview, best practices, and memory [5] [9] [19]

- The defaults are usually enough. Instructions should cover only what Claude can't find in the repository.
- Rules that must always hold belong in hooks or permission rules, not in prompt text.
- Shouted instructions, "be thorough", and "keep going" are listed as habits to drop.
- A reviewer that is told to find problems will always find some.
- Claude Code reads `AGENTS.md` by itself only when there is no `CLAUDE.md`. With both files, `CLAUDE.md` has to import `@AGENTS.md`.

### MCP [7]

MCP connects Claude to outside systems. Nothing in this toolkit needs one, and tool search already limits the context cost of the servers a user has. The toolkit ships no server and requires none.

## Built-in features by work area

This table covers the nine areas in the project brief. "None" means the project deliberately ships nothing there.

| Area | Already in Claude Code | What is left | Decision |
| :- | :- | :- | :- |
| Coding | Default behaviour, `/simplify`, `/verify`, `/run` | Nothing general that isn't already covered | None |
| Debugging | Default behaviour. `/debug` is for Claude Code's own session log | Proving the cause before editing | `root-cause` in the MVP |
| Testing | Default behaviour | Proving that a test can fail | `test-strength` in the MVP |
| Mathematical verification | Default behaviour | Calculating with a tool and checking a second way | `math-check` in the MVP |
| Task planning | Plan mode, `/plan`, `/goal` | Turning a vague request into a check that can pass or fail | `task-brief` in the MVP, run by the user only |
| Context optimization | `/context`, `/compact`, `/autocompact`, `/doctor`, `/skill-doctor`, `/usage` | A verified note to carry across `/clear` | `handoff` in the MVP, run by the user only |
| Code review | `/code-review`, `/security-review`, the security-guidance plugin | Nothing | None. Documentation points to the built-ins |
| Visual design | `/design` for mockups, `/dataviz` for charts | Rendering a real page, looking at it, and fixing what is wrong | `visual-polish` in the MVP |
| Research | `/deep-research` for the web | Answering from a repository or a set of documents | Deferred until after the first evaluation |

Whether the "what is left" column describes a real weakness is a hypothesis. [BENCHMARK.md](BENCHMARK.md) defines how each one is tested, and a skill that shows no benefit is removed.

### Overlap with other plugins

Anthropic's marketplace also lists plugins that work in the same areas [26]. They aren't built in, but users may already have them.

| Plugin | Overlaps with | Difference |
| :- | :- | :- |
| `frontend-design` | `visual-polish` | It guides style, typography, and layout choices. `visual-polish` renders the result and fixes what it sees. The two should work together |
| `superpowers` | `root-cause`, `test-strength` | It is a complete way of working with many skills. This toolkit is a few separate ones |
| `math-olympiad`, `math-proof` | `math-check` | They target hard proofs and competition problems. `math-check` covers calculations in everyday work |

The descriptions come from the marketplace listing, plus the first part of the `frontend-design` skill. The plugins weren't tested. Before release, `visual-polish` should be compared with `frontend-design`.

## The built-in evaluation tool

`claude plugin eval` runs each case with and without the plugin, grades both, and reports the difference [10].

| Need | `claude plugin eval` | Extra runner |
| :- | :- | :- |
| Does the right skill load for this prompt? | Yes | Not needed |
| Is the answer's text or file output acceptable? | Yes | Not needed |
| Do hidden tests pass on the changed code? | No custom code graders | Needed |
| Does it work next to an existing `CLAUDE.md`? | Doesn't load project or user configuration | Needed |
| Is effort fixed for each run? | No flag found in its help output | Needed |
| Tokens and tool calls for each run | Not found in its documentation | Needed |

`--bare` looks like a good way to isolate runs, but it skips skill discovery and gives Claude only the shell and file tools [20]. That would change the very thing being measured, so neither arm uses it.

## Checked locally

| Check | Result |
| :- | :- |
| Validate a plugin named `claude-workflow-lab` | Fails: the name is reserved |
| Validate a plugin named `workflow-lab` with `--strict` | Passes |
| Validation and `claude plugin details` with an empty configuration | Both work without a sign-in, so CI can use them |
| `claude plugin details` on the six skills, signed in | 358 tokens in total, of which about 288 are for the four automatic skills |
| The same command without a sign-in or a network connection | About 30% lower, because it falls back to a rough estimate |
| `claude plugin details` on a skill that only a user can start | Counted in the total, although the documentation says Claude isn't told about it |
| Install and uninstall in a separate configuration | Existing settings keep their values. Two plugin records are added, then removed |
| Validate a small mod with a `Stop` handler | Passes, and lists its events and its `$.process.run` call |
| `claude plugin test` on that mod | 1 test passes in 0.15 s, without a session |
| Headless Chrome 159 with a 360-pixel window | The page is laid out at 500 pixels and the picture is cropped to 360 |
| The same page inside a 360-pixel frame | The page is laid out at 360 pixels, as on a phone |
| Chrome 159 inside Claude Code's sandbox on macOS | Doesn't start, whatever the sandbox settings. The benchmark renders pages outside the sandbox instead |
| `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` with `--permission-mode dontAsk` | Claude Code changes the mode to `default` and refuses ordinary commands. The benchmark uses the sandbox's credential rules instead |
| Claude Code 2.1.352 sandbox on GitHub's Ubuntu machines | Works only with the documented AppArmor profile, and after removing Ubuntu's own `bwrap-userns-restrict` profile. A closed folder looks empty, while macOS refuses to list it |
| A long `CLAUDE_CODE_TMPDIR` | Shell commands get a temporary folder that all sessions share. A path of up to 30 characters worked |
| `blockReadsOutsideWorkingDirectories` with a plugin elsewhere on disk | The extra files of its skills can't be opened. They can if the plugin is inside the configuration folder |
| `mktemp -d` in the sandbox on macOS | Fails, because it ignores `TMPDIR`. `mktemp -d "${TMPDIR:-/tmp}/name.XXXXXX"` works |
| Proposed skill names against the built-in command list | No collisions |

## Not verified

These points are assumptions until the milestone shown in [ROADMAP.md](ROADMAP.md).

- Whether the skills load at the right time, and whether Claude follows them as intended. The [pilot](BENCHMARK.md#what-the-pilot-showed) gives only a first impression. (M4)
- The browser commands in `visual-polish` on Linux and Windows. They were tested only on macOS. (M3)
- Whether `claude plugin eval --json` includes token counts. (M4)
- `--max-turns` is documented but doesn't appear in `claude --help` for 2.1.352. The runner uses `--max-budget-usd` and a time limit instead.
- Whether the benchmark runner works in WSL2. It was tested on macOS, and CI tests the controlled track on Linux. (Long-horizon track)
- Whether the four model IDs are all available to the account used for the benchmark. (M3)

## Sources

All pages were read on 2026-12-22. The first eight were named in the project brief.

1. [Prompting Claude Opus 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6)
2. [Skills](https://code.claude.com/docs/en/skills)
3. [Plugins](https://code.claude.com/docs/en/plugins)
4. [Hooks](https://code.claude.com/docs/en/hooks)
5. [Features overview](https://code.claude.com/docs/en/features-overview)
6. [Settings](https://code.claude.com/docs/en/settings)
7. [MCP](https://code.claude.com/docs/en/mcp)
8. [Effort](https://platform.claude.com/docs/en/build-with-claude/effort)
9. [Best practices](https://code.claude.com/docs/en/best-practices)
10. [Plugin evals](https://code.claude.com/docs/en/plugin-evals)
11. [Model configuration](https://code.claude.com/docs/en/model-config)
12. [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)
13. [Plugin components](https://code.claude.com/docs/en/plugins/components)
14. [Plugin manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference)
15. [Plugin loading](https://code.claude.com/docs/en/plugins/loading)
16. [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview) and [mod events](https://code.claude.com/docs/en/plugins/mods/events)
17. [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin)
18. [Setup](https://code.claude.com/docs/en/setup)
19. [Memory](https://code.claude.com/docs/en/memory)
20. [Headless mode](https://code.claude.com/docs/en/headless)
21. [Commands](https://code.claude.com/docs/en/commands)
22. [Cost tracking in the Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking)
23. [Prompting Claude Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5)
24. [Prompting Claude Sonnet 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-6)
25. [Prompting Claude Sonnet 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5)
26. [Anthropic's plugin marketplace](https://github.com/anthropics/claude-plugins-official)
