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
- [x] CI runs for pull requests and for `main`. The repository's Actions tab shows the current result

**Done when** CI passes, and the same checks fail on a deliberately broken skill. The broken skill was tested locally.

## M2: Skills (written, not yet run with a model)

- [x] `visual-polish`, `test-strength`, `root-cause`, and `math-check`
- [x] `task-brief` and `handoff`
- [x] Practice loading prompts for the four automatic skills
- [x] All free checks pass, and the browser commands in `visual-polish` work on macOS

The pilot is the only paid evaluation planned for now, so it is also the first time a model runs these skills. Practice runs and loading tests come later and need approval.

## M3: Benchmark runner and pilot (runner built, pilot not started)

- [x] `benchmark/run.mjs` with a plan, a rehearsal with a simulated API, and spending limits
- [x] Isolation, checked before every benchmark
- [x] A browser check for visual tasks that needs no packages
- [x] One task each for `visual-polish`, `test-strength`, and `root-cause`
- [ ] The [24-run pilot](BENCHMARK.md#pilot-24-runs) on Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5. Approved on 2026-12-23 with a limit of $25

**Done when** the pilot's cost, latency, and failures are reported, along with whether the skills loaded and were followed. It isn't evidence that the toolkit helps.

**Decision point:** the maintainer uses the measured cost to choose the size of the full evaluation, or to stop.

## Community benchmark (topics approved, not yet run)

- [x] Eight [topics](../community-benchmarks/topics/README.md) with prompts, starting files, hidden checks, and reference solutions
- [x] One command that runs four conditions, prepares a blind review, and writes the submission
- [x] Topics approved by the maintainer
- [ ] First results from team members

It runs next to the milestones, and no milestone depends on it.

## Long-horizon benchmark (design approved, not approved to run)

- [x] Two [projects with six stages](LONG_HORIZON.md), rehearsed on macOS with a simulated API
- [x] Briefs and notes for `task-brief` and `handoff`, with the same requests in every condition
- [x] A rehearsal in WSL2 on the maintainer's Windows desktop, with the [Windows guide](WINDOWS.md)
- [ ] First paid run there, after approval of a model and a spending limit

## M4: Full evaluation (not approved)

- Tune the skills with practice tasks and the loading prompts, then freeze them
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
