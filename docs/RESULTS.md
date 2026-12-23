# Results

Written by `node scripts/results.mjs` from the published files. The three tracks are never combined, and neither are models. [How to read them](BENCHMARK.md#three-tracks)

## Controlled

Our own runs. Until the full evaluation, they are too few to show whether the skills help. Every run solved everything, so these tasks were too easy to tell the conditions apart. [Method](BENCHMARK.md)

### Controlled: Opus 5.5, medium effort

| Condition | Solved completely | Median time | Median context | Median output |
| :- | -: | -: | -: | -: |
| A: Claude Code | 3 of 3 tasks | 0.9 min | 176,101 tokens | 5,622 tokens |
| B: With Workflow Lab | 3 of 3 tasks | 1.0 min | 149,067 tokens | 5,718 tokens |

### Controlled: Opus 5.6, medium effort

| Condition | Solved completely | Median time | Median context | Median output |
| :- | -: | -: | -: | -: |
| A: Claude Code | 3 of 3 tasks | 0.7 min | 76,005 tokens | 4,983 tokens |
| B: With Workflow Lab | 3 of 3 tasks | 0.8 min | 83,457 tokens | 5,774 tokens |

### Controlled: Sonnet 5.5, medium effort

| Condition | Solved completely | Median time | Median context | Median output |
| :- | -: | -: | -: | -: |
| A: Claude Code | 3 of 3 tasks | 0.4 min | 88,768 tokens | 2,844 tokens |
| B: With Workflow Lab | 3 of 3 tasks | 0.6 min | 128,174 tokens | 4,495 tokens |

### Controlled: Sonnet 5.6, medium effort

| Condition | Solved completely | Median time | Median context | Median output |
| :- | -: | -: | -: | -: |
| A: Claude Code | 3 of 3 tasks | 0.5 min | 73,654 tokens | 3,991 tokens |
| B: With Workflow Lab | 3 of 3 tasks | 0.5 min | 76,926 tokens | 4,807 tokens |

### Controlled: every run

Each cell shows A / B. There is one run for each, so a difference between two runs can be chance.

Costs are estimates by Claude Code and not a bill. They are shown as if the cache had been empty at the start of every session, because the second run of a pair could reuse a part of what the first one had paid for. As recorded, all runs together cost $5.09.

| Task | Model | Score | Time | Output tokens | Estimated cost | Skill loaded in B |
| :- | :- | -: | -: | -: | -: | :- |
| `invoice-discount` | Opus 5.5 | 1.00 / 1.00 | 47 s / 39 s | 3,882 / 3,283 | $0.29 / $0.27 | `root-cause`: yes |
| `loans-page` | Opus 5.5 | 1.00 / 1.00 | 74 s / 60 s | 6,415 / 5,718 | $0.42 / $0.38 | `visual-polish`: yes |
| `parking-tests` | Opus 5.5 | 1.00 / 1.00 | 51 s / 78 s | 5,622 / 8,447 | $0.30 / $0.40 | `test-strength`: no |
| `invoice-discount` | Opus 5.6 | 1.00 / 1.00 | 19 s / 20 s | 1,887 / 2,188 | $0.23 / $0.25 | `root-cause`: yes |
| `loans-page` | Opus 5.6 | 1.00 / 1.00 | 73 s / 65 s | 7,481 / 6,715 | $0.51 / $0.47 | `visual-polish`: yes |
| `parking-tests` | Opus 5.6 | 1.00 / 1.00 | 42 s / 46 s | 4,983 / 5,774 | $0.29 / $0.33 | `test-strength`: yes |
| `invoice-discount` | Sonnet 5.5 | 1.00 / 1.00 | 19 s / 19 s | 2,082 / 2,047 | $0.11 / $0.12 | `root-cause`: yes |
| `loans-page` | Sonnet 5.5 | 1.00 / 1.00 | 23 s / 41 s | 2,844 / 4,495 | $0.12 / $0.19 | `visual-polish`: yes |
| `parking-tests` | Sonnet 5.5 | 1.00 / 1.00 | 38 s / 37 s | 5,806 / 5,738 | $0.15 / $0.15 | `test-strength`: no |
| `invoice-discount` | Sonnet 5.6 | 1.00 / 1.00 | 18 s / 20 s | 2,330 / 2,702 | $0.11 / $0.13 | `root-cause`: yes |
| `loans-page` | Sonnet 5.6 | 1.00 / 1.00 | 40 s / 60 s | 4,884 / 7,299 | $0.19 / $0.27 | `visual-polish`: yes |
| `parking-tests` | Sonnet 5.6 | 1.00 / 1.00 | 27 s / 32 s | 3,991 / 4,807 | $0.13 / $0.15 | `test-strength`: yes |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/results-controlled-cost-dark.svg">
  <img src="assets/results-controlled-cost-light.svg" width="480" alt="Estimated cost of each run with an empty cache, without and with Workflow Lab. Opus 5.5, invoice-discount: $0.29 and $0.27. Opus 5.5, loans-page: $0.42 and $0.38. Opus 5.5, parking-tests: $0.30 and $0.40. Opus 5.6, invoice-discount: $0.23 and $0.25. Opus 5.6, loans-page: $0.51 and $0.47. Opus 5.6, parking-tests: $0.29 and $0.33. Sonnet 5.5, invoice-discount: $0.11 and $0.12. Sonnet 5.5, loans-page: $0.12 and $0.19. Sonnet 5.5, parking-tests: $0.15 and $0.15. Sonnet 5.6, invoice-discount: $0.11 and $0.13. Sonnet 5.6, loans-page: $0.19 and $0.27. Sonnet 5.6, parking-tests: $0.13 and $0.15.">
</picture>

Files:

- [2026-12-23-pilot](../benchmark/results/controlled/2026-12-23-pilot)

## Long-horizon

No results yet.

## Community

No results yet.
