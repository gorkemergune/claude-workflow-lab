---
name: handoff
description: Writes a short, verified note for continuing this work in a new session.
argument-hint: "[file path]"
disable-model-invocation: true
license: Apache-2.0
---

# Handoff

Write a note that lets a new session, with no memory of this one, continue the work.

File path: $ARGUMENTS

- **With a path:** save the note there. If the file exists and isn't an earlier handoff note, ask before replacing it.
- **Without a path:** don't create a file. Put the note in your reply.

The user's request and the project's own instructions come first wherever they differ from this skill.

## Check the facts

Don't rely on the conversation for anything that can be checked now:

- the current branch and `git status --short`, if this is a Git repository
- the main test or check, if it is quick and harmless
- that every file and command named in the note exists

## Write the note

Keep it under 60 lines. Write facts, not the story of the session.

- **Goal:** what the user wants, and their instructions that still apply.
- **State:** what is done, what is half done, and what hasn't been started.
- **Checked:** the commands you just ran and their results. Mark everything else as not checked.
- **Decisions:** what was decided and why, so that it isn't reopened.
- **Dead ends:** what was tried and why it failed.
- **Files:** the ones that matter, with a few words on each, and any uncommitted changes.
- **Next step:** the first concrete action.

Never include passwords, keys, tokens, or personal data. Say where they are kept instead.

## Tell the user how to use it

After `/clear`, they can paste the note, or ask Claude to read the file. If they only want to free up space in this conversation, `/compact` is simpler.
