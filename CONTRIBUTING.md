# Contributing

Thank you for your interest. The project is in [early development](docs/ROADMAP.md), and the skills haven't been tested with a model yet.

## What helps now

- Mistakes in [RESEARCH.md](docs/RESEARCH.md), with a link to the official page
- Problems with the [benchmark design](docs/BENCHMARK.md), especially anything that would favour our own skills
- A [community benchmark result](docs/COMMUNITY_BENCHMARK.md) for two or three topics
- A [topic](community-benchmarks/topics/README.md#suggest-a-topic) for the community benchmark
- Real examples that could become benchmark tasks: bugs, weak tests, wrong calculations, or poor-looking pages that Claude Code produced

Please open an issue before writing code. For a community result, [choose your topics](https://github.com/gorkemergune/claude-workflow-lab/issues/new?template=community-benchmark.yml) instead. Remove private code and personal data from anything you share.

## Checking a change

You need Node.js 22.15 or later. The last three commands also need Claude Code 2.1.352 or later, and the last two need macOS, Linux, or WSL2 with Chrome, Chromium, or Edge.

```bash
npm run check            # repository rules
npm test                 # unit tests and task graders
npm run check:claude     # validate, install and remove the plugin in a temporary folder
npm run check:benchmark  # rehearse the controlled benchmark with a simulated API
npm run check:tracks     # rehearse parts of the community and long-horizon tracks
```

None of them calls a model, needs an account, or changes your own Claude Code settings. CI runs the same commands.

To change the simulated README demo, edit [the page](scripts/demo/index.html) and its CSS or JavaScript. Run `node scripts/demo.mjs` with Chrome, Chromium or Edge installed to record both sizes and their reduced-motion stills.

## Proposing a skill

A proposal needs answers to these questions:

1. **Problem:** what does Claude Code get wrong today? Include at least three examples and the model used.
2. **Existing tools:** why don't the built-in commands or Anthropic's own plugins solve it?
3. **Claim:** what should improve, and which metric would show it?
4. **Loading:** which requests should load the skill, and which similar ones shouldn't?
5. **Cost:** how many tokens does its description add to every session, and how much extra work does it lead to?

The skill is accepted only if it meets the [rule for keeping a skill](docs/BENCHMARK.md#rule-for-keeping-a-skill). A negative result is still worth publishing.

## Requirements for changes

- All checks pass.
- Skills follow the [rules for every skill](docs/ARCHITECTURE.md#rules-for-every-skill), and automatic ones have prompts in `benchmark/loading-prompts.json`.
- No new packages.
- Documents that mention a changed name, limit, or behaviour are updated in the same pull request.
- The change is listed under "Unreleased" in [CHANGELOG.md](CHANGELOG.md).

Pull requests don't need to include a paid benchmark run. A maintainer runs those with an agreed spending limit. If you run one yourself, include the raw results.

## Performance claims

Don't write that something is faster, cheaper, or better without a link to a published result. Name the model, effort level, and version, and give the range of uncertainty. Results for one model say nothing about another.

## Security

Report security problems privately through the repository's **Security** tab on GitHub, not in a public issue.

## License

Contributions are accepted under the [Apache-2.0 license](LICENSE), as described in section 5 of the license.
