# Third-party skills in the benchmark

Conditions C and D use skills of other authors, so that Workflow Lab isn't compared only with plain Claude Code. Every skill has a fixed version. The list that the runner uses is [`benchmark/third-party.json`](../benchmark/third-party.json), and `npm run check` fails if this page says something else.

## Sources

| Source | Version | Commit | Date | License |
| :- | :- | :- | :- | :- |
| [`obra/superpowers`](https://github.com/obra/superpowers) | 7.1.0, tag `v7.1.0` | `522986dabe61efd8bee711a6ffe30df679cf6195` | 2026-12-11 | MIT |
| [`anthropics/skills`](https://github.com/anthropics/skills) | No releases, so the commit counts | `c82f95bc9d46711013adb11f692bcd915f559ce0` | 2026-12-04 | Apache-2.0 |

## Skills

| Skill, at its fixed commit | Made for | Used in |
| :- | :- | :- |
| [`superpowers:systematic-debugging`](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/systematic-debugging) | Finding the cause of a bug before fixing it | `debugging-stock`, `helpdesk`, `metering` |
| [`superpowers:test-driven-development`](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/test-driven-development) | Writing a failing test before the code | `algorithms-journeys`, `backend-webhooks`, `fullstack-rooms`, `math-loans`, `testing-shipping`, `helpdesk`, `metering` |
| [`superpowers:verification-before-completion`](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/verification-before-completion) | Running the checks before saying that work is done | `math-loans`, `helpdesk`, `metering` |
| [`superpowers:writing-plans`](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/writing-plans) | Planning work with several steps | `planning-billing`, `helpdesk`, `metering` |
| [`anthropic-skills:frontend-design`](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) | Choosing a visual direction for a page | `frontend-expenses`, `fullstack-rooms`, `helpdesk` |

A task gets only the skills in its row. We chose them by what their descriptions say they are for.

## How they are used

- The runner downloads the commit once, to a folder that Git ignores. Nothing of it is stored in this repository, and no code of it runs during the download.
- Before every session, it compares the files of each skill with a SHA-256 hash in `third-party.json`. If one differs, nothing is run.
- The results record the commits.

## What this comparison can't show

**C tests single skills, not the complete Superpowers plugin.** Its start-up hook, commands, and other skills are left out, because the comparison is about skills. Some skills also mention others that aren't there: `writing-plans` refers to three, and `systematic-debugging` to two, which `debugging-stock` doesn't install. The full plugin could do better or worse than C.

## Changing a version

1. Change `version`, `commit`, `date`, and the hashes in `third-party.json`. `hashSkill` in [`conditions.mjs`](../benchmark/lib/conditions.mjs) calculates them.
2. Read what changed in the skills, and check the license.
3. Update this page. Results with different commits aren't combined.
