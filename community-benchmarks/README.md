# Community benchmark

Small software projects that anyone can run with and without skills. **No results yet.**

| | |
| :- | :- |
| [`topics/`](topics/README.md) | The eight projects, the conditions, and what is measured |
| `results/` | One folder for each contributor and model |
| [`verified.json`](verified.json) | The results whose scores a maintainer has confirmed |
| [`schema.json`](schema.json) | Explains every field of a result |

To take part, follow the [guide](../docs/COMMUNITY_BENCHMARK.md). These are individual reports and [not evidence of performance](../docs/COMMUNITY_BENCHMARK.md#what-these-results-can-and-cant-show).

## Who runs what

Everyone chooses 2 or 3 topics by interest and by the room in their own Claude plan. There is no fixed number of people and no assignment. The [open choices](https://github.com/gorkemergune/claude-workflow-lab/issues?q=is%3Aissue+in%3Atitle+%22Community+benchmark%22) are issues, one for each person.

## For maintainers

1. Read the patches in the pull request first. The next step runs code from a stranger, so do it in a container or another computer without credentials.
2. Run `node benchmark/community.mjs --verify community-benchmarks/results/<folder>`. It repeats the hidden checks and compares the scores.
3. If it succeeds, add the line that it prints to `verified.json` and run `node scripts/results.mjs`.

A changed result has to be verified again, because the line contains a hash of its files.
