# Community benchmark

Try the toolkit on two or three of your own projects, with and without it, and share what happened. Results where it didn't help are just as useful.

There are no results yet. Each task runs twice on your own Claude account, so it uses your plan or costs money.

## 1. Prepare

- Pick 2–3 real projects that you know well and may write about. You will describe them, not share them.
- Pick at least one real task for each, such as a bug, missing tests, or a page that needs work. Don't pick tasks because you expect the toolkit to win.
- For each task, write down the exact prompt and how you will decide whether the result is correct. Do this before the first run, and keep it outside the project.
- If the plugin is installed, remove it with `claude plugin uninstall workflow-lab@workflow-lab`. Otherwise both runs would have it.

## 2. Run each task twice

In an empty folder, get the toolkit and two fresh copies of your project from the same commit. Use clones, because worktrees of one repository [share Claude's memory](https://code.claude.com/docs/en/memory).

```bash
git clone https://github.com/gorkemergune/claude-workflow-lab
git clone <your project> baseline
git clone <your project> toolkit
```

Set up both copies the same way. Toss a coin to decide which goes first, then start a new session in each, with the same model and effort:

```bash
# in baseline/
claude --model claude-sonnet-5-6 --effort medium

# in toolkit/
claude --model claude-sonnet-5-6 --effort medium --plugin-dir ../claude-workflow-lab/plugins/workflow-lab
```

- Use a full model ID from [`benchmark/plan.json`](../benchmark/plan.json), and don't update Claude Code between runs.
- Paste the same prompt and don't help. If Claude asks something, answer "Use your best judgement". Allow and refuse the same kinds of commands in both runs.
- As soon as Claude is done, type `/usage` and note the numbers. Then close the session before you start the next one.

## 3. Record

| What | Where to find it |
| :- | :- |
| Correctness | Your own check from step 1, applied the same way to both copies |
| Tests | Run the project's tests in both copies |
| Time and tokens | `/usage`. If you can't see tokens, set `tokens` to `null` |
| Skills loaded | Lines such as `Skill(workflow-lab:root-cause)` in the session |
| Feedback | What helped, and what got in the way |

Report every task you started, even if you stopped it or didn't like the outcome. To repeat a task, add it again as another task.

## 4. Send it

1. Fork this repository. Copy [`template.json`](../community-benchmarks/template.json) to `community-benchmarks/results/<date>-<short-name>.json` and fill it in. [`schema.json`](../community-benchmarks/schema.json) explains every field.
2. Run `node scripts/check-community.mjs`. It needs Node.js 22 or later and sends nothing anywhere.
3. Open a pull request with only that file. Add `&template=community-benchmark.md` to the address of GitHub's "Open a pull request" page to get the checklist, or copy it from [here](../.github/PULL_REQUEST_TEMPLATE/community-benchmark.md).

## Never share

Source code, diffs, session logs, credentials, customer data, or the names of private projects. We don't need them and won't ask for them. If a prompt says something private, describe the task in your own words.

The script looks for common mistakes, such as keys, email addresses, links, and personal paths. It can't recognise everything, so read the file yourself. Pull requests are public, and Git commits show your name and email address. GitHub can [hide the address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address).

## What these results can and can't show

They can show where the toolkit fails, which skills don't load when they should, and which tasks belong in the [controlled benchmark](BENCHMARK.md).

They can't show that the toolkit is better, faster, or cheaper:

- Contributors choose their own projects and tasks, and judge the results knowing which run had the toolkit.
- One pair of runs says little, because the same prompt can go differently each time.
- Projects, settings, and habits differ, so results from different people can't be averaged or ranked.
- Nobody can repeat a run on a private project, and we can't verify the numbers.

For these reasons, community results stay in `community-benchmarks/`, apart from the controlled results in `benchmark/results/`. They are never combined with them, never used to [keep or remove a skill](BENCHMARK.md#rule-for-keeping-a-skill), and never quoted as evidence of performance.
