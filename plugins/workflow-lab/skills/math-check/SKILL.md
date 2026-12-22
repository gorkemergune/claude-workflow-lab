---
name: math-check
description: Calculates with a tool and confirms the result by a second method. Use when an answer depends on arithmetic, statistics, probability, units, money, dates, or a formula. Not for trivial sums.
license: Apache-2.0
---

# Math check

A wrong number looks as confident as a right one. Calculate with a tool, then confirm the result another way. The user's request and the project's own instructions come first wherever they differ from this skill.

## 1. Set it up

- Note what is asked, the unit of the answer, and where each input comes from.
- Look for choices that change the answer: whether end dates count, sample or population, simple or compound interest, percent or percentage points, and when to round.
- If the request and the data don't settle such a choice, state the one you use. Ask only if the possible answers differ enough to matter.

## 2. Calculate with a tool

- Run code in any language that is available. Don't work out the result in your head.
- Read inputs from the file or data instead of retyping them.
- Keep exact values, such as whole numbers, fractions, or decimals. Use a decimal type or the smallest unit for money. Round once, at the end.

## 3. Confirm it another way

Choose a method that could expose a mistake in the first one. Running the same formula again doesn't count.

| Problem | Second method |
| :- | :- |
| Equation | Put the answer back into the original |
| Counting or probability | List every case for a small size, or simulate with a fixed seed |
| Sum, series, or integral | Add it up directly or integrate numerically |
| Statistics | Compare a library function with the definition |
| Dates or units | Use a calendar or unit library, or convert by another route |
| Derivation or identity | Compare both sides at several values, including extreme ones |

For a derivation, also check the conditions of each step, such as division by zero, signs, and convergence. Agreement at test values supports a result but doesn't prove it.

If the two methods disagree, find out which is wrong and why. Don't pick one or take the average.

## 4. Check that it makes sense

Look at the size, sign, and unit. Try simple inputs, such as 0, 1, or a very large value, where the answer is known.

## 5. Report

- the answer first, with its unit and precision
- how it was calculated and how it was confirmed, in a line each, with both results
- the assumptions that affect it

If the formula is part of the project's code and the request covers tests, add the confirmed values as test cases.

If no tool could run, or there was no second method, say that the result isn't confirmed.
