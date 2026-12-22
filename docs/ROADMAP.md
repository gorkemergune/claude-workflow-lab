# Roadmap

Milestones are in order and have no dates. Work that calls a paid model, commits, pushes, or publishes needs the maintainer's approval each time.

## M0: Research and design (done)

- [x] Read the official documentation and record what applies
- [x] Propose the architecture, MVP, and benchmark
- [x] Maintainer approved the design with changes on 2026-12-22

## M1: Foundation (done)

- [x] Marketplace file, plugin manifest, and plugin README
- [x] Repository checks and unit tests
- [x] Install test that confirms user settings stay unchanged
- [x] CI configuration without credentials
- [x] Model list and run counts in `benchmark/plan.json`
- [x] CI runs on every push. The repository's Actions tab shows the current result

**Done when** CI passes on a pull request and fails on a deliberately broken skill. The broken skill has been tested locally only.

## M2: Skills

- For each automatic skill, write its loading prompts and practice tasks before the skill itself
- `visual-polish`, `test-strength`, and `root-cause` first, because the pilot needs them. Then `math-check`
- `task-brief` and `handoff`

**Done when** all six skills pass the free checks. Practice runs and loading tests call a model, so they wait for approval.

## M3: Benchmark runner and pilot

- `benchmark/run.mjs` and `benchmark/report.mjs`, tested with recorded output
- A browser check for visual tasks that needs no packages
- One task each for `visual-polish`, `test-strength`, and `root-cause`
- The [24-run pilot](BENCHMARK.md#pilot-24-runs) on Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5, once the maintainer gives the go-ahead

**Done when** the pilot's cost, latency, and failures are reported. It isn't evidence that the toolkit helps.

**Decision point:** the maintainer uses the measured cost to choose the size of the full evaluation, or to stop.

## M4: Full evaluation (not approved)

- **Stage A:** Opus 5.6 and Sonnet 5.6, followed by the [comparison of Sonnet with the toolkit and plain Opus](BENCHMARK.md#secondary-comparison-sonnet-with-the-toolkit-and-plain-opus)
- **Stage B:** Opus 5.5 and Sonnet 5.5

**Done when** every skill has a published result for each tested model and a decision to keep or remove it.

## M5: First release, v0.1.0

- Remove skills that didn't meet the rule
- Check the built-in feature list again for overlap
- Someone other than the author repeats the pilot
- Update the changelog and tag the release, after approval

**Done when** the [acceptance criteria](PRD.md#acceptance-criteria) are met.

## After the first evaluation

None of these is promised. Each needs evidence of a gap and a way to measure it.

| Candidate | Open question |
| :- | :- |
| Research inside a repository or document set | Does it reduce reading without lowering accuracy? |
| `workflow-lab-gate`, an optional check before Claude finishes | Is it worth having if it doesn't run on Team and Enterprise plans by default? |
| Fable and other models | Does someone have access and a budget to test them? |
| Other effort levels | Do the results hold at `low` or `high`? |
| Trimming long command output | Does Claude Code's own limit already solve this? |
| Listing in Anthropic's plugin directory | Is there an icon and a stable release? |
