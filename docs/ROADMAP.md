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

## M2: Skills (written, run only in the pilot)

- [x] `visual-polish`, `test-strength`, `root-cause`, and `math-check`
- [x] `task-brief` and `handoff`
- [x] Practice loading prompts for the four automatic skills
- [x] All free checks pass, and the browser commands in `visual-polish` work on macOS

The pilot was the first time a model ran these skills. What it and the follow-up showed about loading is in [Skill versions](SKILL_VERSIONS.md).

- [x] An untested release candidate with two reworded descriptions, kept apart from the evaluated version
- [ ] A loading test of the candidate, which is prepared and needs approval

## M3: Benchmark runner and pilot (done)

- [x] `benchmark/run.mjs` with a plan, a rehearsal with a simulated API, and spending limits
- [x] Isolation, checked before every benchmark
- [x] A browser check for visual tasks that needs no packages
- [x] One task each for `visual-polish`, `test-strength`, and `root-cause`
- [x] The [24-run pilot](BENCHMARK.md#what-the-pilot-showed) on Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5, on 2026-12-23

**Done when** the pilot's cost, latency, and failures are reported, along with whether the skills loaded and were followed. It isn't evidence that the toolkit helps.

**Decision point:** the maintainer uses the measured cost to choose the size of the full evaluation, or to stop. The pilot tasks were too easy, so harder ones come first.

## Follow-up to the pilot (done)

- [x] Analysis of the pilot's ceiling effect
- [x] Four harder tasks for `root-cause`, `test-strength`, and `math-check`, and two that fit none of our skills
- [x] [Criteria](FOLLOW_UP.md#criteria-fixed-before-the-first-run) and a balanced order, fixed before the first run
- [x] All 24 sessions rehearsed with a simulated API
- [x] The [24 runs](FOLLOW_UP.md#what-it-showed) on Opus 5.6 and Sonnet 5.6, on 2026-12-23. All scored 1.00, so the tasks were too easy again

**Done when** all 24 runs are published in their own section, with every pair. It can show whether these tasks are hard enough, but not whether the toolkit helps.

## Community benchmark (topics approved, not yet run)

- [x] Eight [topics](../community-benchmarks/topics/README.md) with prompts, starting files, hidden checks, and reference solutions
- [x] One command that runs four conditions, prepares a blind review, and writes the submission
- [x] Topics approved by the maintainer
- [x] A guide without a fixed number of people. Everyone chooses 2 or 3 topics by interest and by the room in their Claude plan
- [ ] First results from team members

It runs next to the milestones, and no milestone depends on it.

## Long-horizon benchmark (phase 1 has run, phase 2 is not approved)

- [x] Two [projects with six stages](LONG_HORIZON.md), rehearsed on macOS with a simulated API
- [x] Briefs and notes for `task-brief` and `handoff`, with the same requests in every condition
- [x] A rehearsal in WSL2 on the maintainer's Windows desktop, with the [Windows guide](WINDOWS.md)
- [x] A fixed plan for [8 runs in two phases](LONG_HORIZON.md#the-comparison), with measures, a blind review, and an estimate
- [x] All 8 runs rehearsed, including one that was stopped and continued
- [x] Phase 1: the 4 `metering` runs
- [ ] Phase 1: blind review and published results
- [ ] Phase 2: random numbers for the copies that can't be worked out from the public seed
- [ ] Phase 2: the 4 `helpdesk` runs, after a decision based on phase 1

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
