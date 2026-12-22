---
name: task-brief
description: Turns a request into a short brief with a goal, limits, and checks that pass or fail.
argument-hint: "[request]"
disable-model-invocation: true
license: Apache-2.0
---

# Task brief

Write a brief for this request:

$ARGUMENTS

If nothing is written above, use the task under discussion. If there isn't one, ask what the brief is for.

Don't start the work and don't change any files. The project's own instructions come first wherever they differ from this skill.

## Gather the facts

Read only what the brief needs: the files the request touches, the commands the project really uses to test and build, and its rules. If a check is quick and harmless, run it, so the brief can say whether it passes today.

## Write the brief

Keep it under 40 lines and use these headings:

- **Goal:** the result, and who needs it, in one or two sentences.
- **Done when:** two to five checks. Each one names a command or an action and the result to expect. Add today's result if you ran it.
- **Not included:** nearby work that someone might expect.
- **Limits:** rules that the request or the project sets, such as files to leave alone or no new packages. Don't invent any.
- **Questions:** at most three, and only if the answer changes the work. Give the assumption you would use without an answer.
- **First step:** the first concrete action.

Replace vague words with something that can be measured. "Faster" needs a number and a way to measure it. If the number isn't known, make it a question.

## Hand it over

End with the way to continue that fits best:

- **Plan mode**, if the approach is still open.
- **`/goal`**, if the checks are clear. Write the full line, ready to paste. Name the commands whose output will show success, and add a stop, such as "or stop after 20 turns". The goal is judged only from the conversation, so every check must appear in Claude's output. The limit is 4,000 characters.
