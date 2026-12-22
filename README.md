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

## Early development

The plugin is unreleased. No model has been evaluated with these skills yet.

The [benchmark](docs/BENCHMARK.md) will compare the same tasks with and without the skills. We'll remove any skill that shows no measurable benefit.

## Community benchmark

[Run the same tasks](docs/COMMUNITY_BENCHMARK.md) with and without the toolkit on 2–3 of your own projects. Submit one small JSON file in a pull request. We never need your code or session logs.

---

<sub>[Contributing](CONTRIBUTING.md) · [Apache-2.0](LICENSE)<br>Independent project. Not made or endorsed by Anthropic.</sub>
