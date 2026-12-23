<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wordmark-dark.svg">
  <img src="docs/assets/wordmark-light.svg" width="480" alt="Claude Workflow Lab">
</picture>

Six skills for Claude Code to check its own work. Four load automatically. Two start on command.

<picture>
  <source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="docs/assets/demo-phone-still.gif">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-still.gif">
  <source media="(max-width: 600px)" srcset="docs/assets/demo-phone.gif">
  <img src="docs/assets/demo.gif" width="830" alt="Simulated $50 shipping test. Workflow Lab loads test-strength automatically. Both tests pass. Changing >= to > in a temporary copy makes the test fail there.">
</picture>

A test can pass and still miss a bug. Failing on the broken copy shows that this one can catch it.

## Get started

Install with Claude Code 2.1.352 or later.

```bash
claude plugin install workflow-lab --marketplace gorkemergune/claude-workflow-lab
```

Start `claude` and ask as usual. Try asking it to test free shipping on orders of $50 or more.

[Examples for all six skills](docs/GUIDE.md) · [Settings and removal](docs/GUIDE.md#what-changes)

## Results

The plugin is unreleased. Three separate tracks compare the same work with and without it, and a skill that shows no measurable benefit will be removed.

<!-- results:start -->

| Track | What it tests | Results |
| :- | :- | :- |
| [Controlled](docs/BENCHMARK.md) | One skill at a time, on short tasks | [2 published](docs/RESULTS.md#controlled) |
| [Long-horizon](docs/LONG_HORIZON.md) | Projects that grow over six stages | None yet |
| [Community](docs/COMMUNITY_BENCHMARK.md) | Eight small projects, run by contributors | None yet |

**Controlled, follow-up.** Our own runs. Until the full evaluation, they are too few to show whether the skills help. Every run solved everything, so these tasks were too easy to tell the conditions apart.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/results-controlled-follow-up-dark.svg">
  <img src="docs/assets/results-controlled-follow-up-light.svg" width="480" alt="Tasks solved completely. Opus 5.6, medium effort: Claude Code 6 of 6, With Workflow Lab 6 of 6. Sonnet 5.6, medium effort: Claude Code 6 of 6, With Workflow Lab 6 of 6.">
</picture>

- **Supported by statistics:** nothing yet. No benefit has been shown.
- **Only observed in these 24 runs:** the fitting skill loaded in 6 of 8 sessions. Where none fits, one of our skills loaded in 0 of 4.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/results-controlled-follow-up-cost-dark.svg">
  <img src="docs/assets/results-controlled-follow-up-cost-light.svg" width="480" alt="Estimated cost of each run, without and with Workflow Lab. The results page has the same numbers in a table.">
</picture>

[Every run, and the pilot](docs/RESULTS.md)

<!-- results:end -->

**Take part:** choose 2 or 3 [topics](community-benchmarks/topics/README.md), run them on your own Claude account, and send the comparison in a pull request. [Guide](docs/COMMUNITY_BENCHMARK.md)

---

<sub>[Contributing](CONTRIBUTING.md) · [Apache-2.0](LICENSE)<br>Independent project. Not made or endorsed by Anthropic.</sub>
