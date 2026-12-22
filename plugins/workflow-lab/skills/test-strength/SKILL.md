---
name: test-strength
description: Checks that tests can really fail by breaking the code on purpose. Use when writing or improving tests, or when asked whether tests are good enough. Not for just running tests.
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

## 3. Break the code on purpose

For each behaviour the new tests cover, make one small fault that someone could plausibly introduce, and run the tests that should notice:

- move a boundary, such as `>=` to `>`
- reverse or remove a condition
- change a constant or an operator
- skip a call or return early
- ignore an error

Three to eight faults are usually enough.

**Protect the user's work:**

1. Copy each file you will break to a temporary folder outside the project.
2. Make one fault, run the tests, and copy the original back before making the next.
3. At the end, compare every file with its copy and run the new tests once more.

Don't undo a fault with `git checkout`, `git restore`, or `git stash`. They can discard changes the user hasn't committed. Skip any fault that could delete real data, send messages, or spend money.

## 4. Read the result

- **A test fails on its own check:** the fault is caught. A syntax or import error doesn't count.
- **Everything passes:** first make sure the broken code was really used, because builds, caches, and installed copies can hide a change. Then strengthen a test and try the same fault again.
- **No input could show the difference:** the fault is harmless. Choose another.

## 5. Report

- a short table of the faults and the test that caught each one
- faults that nothing caught, and why
- any bug found in the code
- the command that runs the tests, with its final result
- confirmation that every changed file matches its original

If the tests can't run here, say so. Don't claim that they catch anything.
