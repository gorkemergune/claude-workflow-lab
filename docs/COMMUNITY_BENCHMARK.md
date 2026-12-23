# Community benchmark

Run 2 or 3 small software projects with Claude Code, with and without skills, and send us the comparison. One command does the measuring. You judge the quality without knowing which result came from which setup.

Results where our skills didn't help are just as useful. There are no results yet.

**It uses your own Claude account.** Two topics mean 6 sessions, and three mean 9. Every session has a time and cost limit, and you see the total before anything starts. Anyone can take part, alone or in a team of any size.

## 1. Prepare

You need macOS or Linux, Git, [Claude Code](https://code.claude.com/docs/en/setup) 2.1.352 or later, and Node.js 22.15 or later. The two topics with a page also need Chrome, Chromium, or Edge. On Windows, follow the [Windows guide](WINDOWS.md). On Linux, [install what the sandbox needs](WINDOWS.md#2-install-the-programs).

[Fork this repository](https://github.com/gorkemergune/claude-workflow-lab/fork), then clone it into your home folder, which the sessions can't read. Don't keep a second copy anywhere else.

```bash
git clone https://github.com/<your-name>/claude-workflow-lab
cd claude-workflow-lab
```

Your own plugins, skills, and settings can stay. The sessions don't see them.

## 2. Choose

Pick 2 or 3 [topics](../community-benchmarks/topics/README.md) that interest you and that your Claude plan has room for. Nobody assigns them.

- **Interest:** take a kind of work that you know, because you will judge the results. Don't choose a topic because you expect a certain result.
- **Usage:** the first command of the next step shows what similar sessions of ours used with your model. With a subscription, sessions count towards the limits of your plan. Type `/usage` in Claude Code to see how much is left. If you have little room, choose 2 topics with the lowest limits, and a Sonnet model.
- **Model:** use one model for all your topics. Results of different models are never combined.

Then [tell us your choice](https://github.com/gorkemergune/claude-workflow-lab/issues/new?template=community-benchmark.yml). Look at the [choices of others](https://github.com/gorkemergune/claude-workflow-lab/issues?q=is%3Aissue+in%3Atitle+%22Community+benchmark%22) first: a second result for the same topic and model is as welcome as a new topic, because one session says little.

## 3. Rehearse for free

```bash
node benchmark/community.mjs --topics debugging-stock,testing-shipping --model claude-sonnet-5-6
node benchmark/community.mjs --topics debugging-stock,testing-shipping --model claude-sonnet-5-6 --mock
```

The first command shows the plan, the limits, and the usage of similar sessions. The second runs everything with a simulated model, so you find out whether your computer is ready. Add `--with-combined` to both if you also want condition D.

## 4. Run

On Linux and WSL2, sign in with your Claude subscription. On macOS, the sign-in is kept in the Keychain, so make a token with [`claude setup-token`](https://code.claude.com/docs/en/authentication) and set it as `CLAUDE_CODE_OAUTH_TOKEN` instead. You can also set `ANTHROPIC_API_KEY`.

```bash
claude auth login
node benchmark/community.mjs --topics debugging-stock,testing-shipping --model claude-sonnet-5-6 --paid --max-total-usd 18
```

Leave the computer alone while it runs, because other heavy work changes the times.

If your plan reaches its limit, the run stops, and finished sessions are kept. Wait until the limit resets, then use the command that it printed to continue. Keep [usage credits](https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans), also called extra usage, turned off in your Claude settings if you don't want to pay for more than your plan.

## 5. Judge without knowing

Open the `review` folder that the command names. Every topic has numbered copies of the finished project, in random order. Answer the questions in `review.json` with 0, 1, or 2 points, and write what helped and what got in the way.

**Do this before you open `report.html` or `results.json`**, because they show which copy is which.

## 6. Send it

```bash
node benchmark/community.mjs --finish <folder> --name <short-name>
node scripts/check-community.mjs
```

The first command writes `community-benchmarks/results/<date>-<short-name>/`: one file with the numbers, and Claude's changes for each session. Read them, commit only this folder, and open a pull request to our `main` branch. Add `&template=community-benchmark.md` to the address of the page for the checklist, or [copy it](../.github/PULL_REQUEST_TEMPLATE/community-benchmark.md).

Send every topic that you started, whatever the outcome. If a session went wrong for a technical reason, say so in the pull request.

## What becomes public

- The numbers, your points, your feedback, and the code that Claude wrote for our example projects.
- Your name and email address in the Git commit. GitHub can [hide the address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address).

**Never add your own source code, credentials, or session logs.** We don't need them. The benchmark uses only our example projects, session logs stay on your computer, and the check looks for keys, addresses, and personal paths. It can't recognise everything, so read the files yourself.

## How a result is verified

A maintainer applies the submitted changes to the starting files and repeats the hidden checks. If the scores match, the result is listed in [`verified.json`](../community-benchmarks/verified.json) and counts in the [published results](RESULTS.md).

This confirms correctness only. Times, tokens, loaded skills, and review points come from the contributor, and we can't confirm them.

## What these results can and can't show

They can show where skills fail, which ones don't load when they should, and which topics deserve a [controlled test](BENCHMARK.md).

They can't show that Workflow Lab is better, faster, or cheaper:

- One session for each condition says little. The same prompt can go differently each time.
- Contributors choose their topics and use different computers and Claude plans.
- One person judges the quality. Some skills leave traces, such as planning files, that can give the condition away.
- We wrote the topics and one of the compared sets of skills.

For these reasons, community results have their own chart and are never combined with the [controlled](BENCHMARK.md) or [long-horizon](LONG_HORIZON.md) benchmark. They are never used to [keep or remove a skill](BENCHMARK.md#rule-for-keeping-a-skill).
