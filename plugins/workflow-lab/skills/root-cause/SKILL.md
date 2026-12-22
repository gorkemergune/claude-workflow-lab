---
name: root-cause
description: Proves the cause of a bug before changing code. Use when a test fails, something crashes, or results are wrong or intermittent and the cause isn't known. Not for code review or new features.
license: Apache-2.0
---

# Root cause

Fix the cause, not the place where it shows. Don't change the code until you can say what is wrong and show it. The user's request and the project's own instructions come first wherever they differ from this skill.

If the error message already names the mistake, such as a typo or a missing import, fix it and go to step 5.

## 1. Make it fail on demand

- Find the shortest command that shows the problem, and keep its output.
- For an intermittent problem, run it many times and note how often it fails. Try changing the order, timing, time zone, or random seed.
- If it can't be reproduced, say so and list what is missing, such as logs, versions, or the input. Don't present a guess as a fix.

## 2. Find where it first goes wrong

- Read the whole output and start with the first error, not the last.
- Follow the wrong value back from where it shows to the first place where it is wrong. That is often in another function or file.
- Compare with a case that works: another input, another environment, or an earlier commit. If you use `git bisect` and there are uncommitted changes, do it in a separate worktree.
- Change one thing at a time. Temporary logging is fine, but remember to remove it.

## 3. State the cause

Say in one or two sentences what is wrong, where it is (`file:line`), and what you observed that shows it. Then test the explanation:

- Does it cover every symptom, including why other cases work?
- Does it predict something you haven't tried yet? Try that.

If either answer is no, go back to step 2. After three wrong explanations, list what has been ruled out and check your assumptions: the input, the configuration, and the version that is really running.

## 4. Fix it there

Make the smallest change at the place where things first go wrong.

These often hide a problem instead of fixing it: an extra null check, a broad `catch`, a retry, a longer timeout, a special case for one input, or a looser test. Use one only if it is the right behaviour, or if the user wants a stopgap. In that case, call it a stopgap.

## 5. Prove it

- Run the command from step 1 again, then the related tests. For an intermittent problem, run it often enough that the old failure rate would have shown.
- If the project has tests, add one for this bug and confirm that it fails without the fix.
- Search for the same mistake elsewhere. Report what you find, and change it only if the request covers it.
- Remove temporary logging and files.

## 6. Report

- the cause and its location
- the evidence: the command, and its result before and after
- what changed
- anything that isn't confirmed
