---
name: test-strength
description: Use when writing, adding, or improving tests, or when asked whether tests are good enough. Checks that they can really fail by breaking the code on purpose. Not for just running tests.
license: Apache-2.0
---

# Test strength

A passing test proves little until it has been seen to fail. Show that each new test catches a real fault. The user's request and the project's own instructions come first wherever they differ from this skill.

## 1. Decide what must hold

- Take the expected behaviour from the request, the documentation, and the callers. Don't copy expected values from what the code returns now, because that turns existing bugs into requirements.
- List the cases worth testing: normal use, each boundary with the values on both sides of it, empty or missing input, errors, and every branch that makes a decision.
- If the code does something different from what was intended, keep the correct expectation and report the bug. Fix the code only if the request covers that.

## 2. Write the tests

- Follow the project's framework, naming, and layout.
- Check results that a caller can see, with exact values. "Isn't empty" or "doesn't throw" rarely catches anything.
- Replace only what is slow, random, or outside the project with a fake. A test that fakes the code under test can't fail.
- Run the tests on the unchanged code first.

## 3. Break a copy, never the user's files

Make every fault in a copy of the project outside the project folder. The user's files stay untouched the whole time, including changes they haven't committed.

1. Create the folder with `mktemp -d "${TMPDIR:-/tmp}/faults.XXXXXX"`.
2. Copy the files as they are now, including uncommitted ones. Leave out `.git` and build output. Link large dependency folders instead of copying them. If the project is too big, copy only the package under test.
3. Run the new tests in the copy. They must pass there before you break anything.
4. Make sure the tests use the copied code. Links and installed packages can lead back to the original.

Then make one small fault at a time that someone could plausibly introduce, run the tests that should notice, and restore the copy:

- move a boundary, such as `>=` to `>`
- reverse or remove a condition
- change a constant or an operator
- skip a call or return early
- ignore an error

Three to eight faults are usually enough. Skip any fault that could delete real data, send messages, or spend money.

If the tests can't run in a copy, don't break the original. Say that the tests haven't been checked this way, and why.

## 4. Read the result

- **A test fails on its own check:** the fault is caught. A syntax or import error doesn't count.
- **Everything passes:** first make sure the broken code was really used, because builds and caches can hide a change. Then strengthen a test in the project, copy it over, and try the same fault again.
- **No input could show the difference:** the fault is harmless. Choose another.

Delete the copy when you are done.

## 5. Report

- a short table of the faults and the test that caught each one
- faults that nothing caught, and why
- any bug found in the code
- the command that runs the tests, with its final result in the project

If the tests can't run at all, say so. Don't claim that they catch anything.
