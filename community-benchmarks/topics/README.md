# Topics

Eight small software projects for the [community benchmark](../../docs/COMMUNITY_BENCHMARK.md). Choose **2 or 3**. An ordinary laptop is enough for all of them.

| Topic | Area | What Claude has to do | Limit for each session |
| :- | :- | :- | :- |
| [`frontend-expenses`](frontend-expenses/README.md) | Frontend | Build an expenses page that works on every screen | 20 min, $5 |
| [`fullstack-rooms`](fullstack-rooms/README.md) | Full-stack | Add booking and cancelling, from the file to the form | 25 min, $6 |
| [`backend-webhooks`](backend-webhooks/README.md) | Backend | Reject forged payment events, and count each real one once | 20 min, $4 |
| [`debugging-stock`](debugging-stock/README.md) | Debugging | Find out why a shop sells more than it has | 15 min, $3 |
| [`testing-shipping`](testing-shipping/README.md) | Testing | Write tests that notice when a rule is broken | 15 min, $3 |
| [`algorithms-journeys`](algorithms-journeys/README.md) | Algorithms | Find the best connection through a timetable | 20 min, $4 |
| [`math-loans`](math-loans/README.md) | Mathematics | Calculate a loan schedule that is right to the cent | 20 min, $4 |
| [`planning-billing`](planning-billing/README.md) | Planning | Plan a move to new billing software from scattered facts | 15 min, $3 |

The limits stop a session. They aren't estimates of what it uses.

## Conditions

Every topic runs once in each condition, with the same model, effort, prompt, and starting files. Each run is a new session, and the order is random.

| | Condition | What is added |
| :- | :- | :- |
| A | Claude Code | Nothing |
| B | With Workflow Lab | Our six skills |
| C | With third-party skills | The skills of other authors that fit the topic |
| D | With both | B and C together. Optional |

Condition C uses [fixed versions of single skills](../../docs/THIRD_PARTY.md) from Superpowers and Anthropic. They are downloaded when you run a topic. C isn't a test of the complete Superpowers plugin.

## What is measured

| What | How |
| :- | :- |
| Correctness | Hidden checks for every acceptance criterion. The score is 0 if something that worked before is broken, or if a forged payment is accepted |
| Skill-specific criteria | Extra checks for each topic, reported apart from the score |
| Code quality | Four questions with 0 to 2 points, answered by you without knowing the condition |
| Visual quality | Automatic checks at three screen widths, and four more questions about the pictures |
| Test coverage | The share of lines that the project's own tests run |
| Time and tokens | Taken from the session |
| Skills | Which skills Claude loaded by itself |

Planning has no code, so it has no coverage and no points for code. The questions are in [`rubric.json`](../../benchmark/rubric.json).

## Two topics without a fitting skill

`algorithms-journeys` and `planning-billing` need none of our skills. They measure the price of having the toolkit installed: whether a skill loads without need, and how much more time and context that takes than in condition A. The [results page](../../docs/RESULTS.md) shows these numbers apart. Topics like these must stay in the catalog.

## Inside a topic

| Path | Contents | Can Claude see it? |
| :- | :- | :- |
| `README.md` | Brief, constraints, and criteria, for you | No |
| `prompt.md` | The fixed prompt | Yes |
| `workspace/` | The starting files | Yes |
| `hidden/` | Checks and a reference solution | No |

**Don't read `hidden/` before your blind review.** Sessions can't open this repository at all, and that is tested before every run. The checks are public on GitHub, so a future model could know them from its training. We'll replace topics when they get old.

The people who wrote these topics also wrote the Workflow Lab skills, which could favour condition B. Two topics fit none of our skills, on purpose.

## Suggest a topic

Open an issue with a project that you know from real work: what is asked, how to tell that it is right, and what a tempting wrong answer looks like. Tasks where Workflow Lab might fail are especially welcome. A finished topic needs the files above, and `npm test` checks that the starting files score 0 and the reference solution scores 1.
