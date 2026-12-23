# Changelog

This file lists notable changes. It follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases will use [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

The skills have run with real models only in a [24-run pilot](docs/BENCHMARK.md#what-the-pilot-showed), its [follow-up](docs/FOLLOW_UP.md), and the first phase of the [long-horizon track](docs/LONG_HORIZON.md), whose results are not open yet. So far, nothing shows whether they help.

### Added

- A plan for [8 long-horizon runs in two phases](docs/LONG_HORIZON.md#the-comparison), with a fixed order, lower limits, and an estimate. The four runs of phase 1 are finished, and their results stay closed until the blind review is complete
- Measures for long runs: rules that are remembered, notes, effort to take over, and facts about the structure of the code
- A blind review of the finished long-horizon projects, with a fixed rubric for architecture and notes
- A stopped long run can go on with stage 4 or 6 instead of starting again
- [Skill versions](docs/SKILL_VERSIONS.md): hashes of the evaluated skills, an analysis of why two of them didn't load, and the untested release candidate `0.1.0-rc.1`
- A prepared loading test for that candidate
- The community command shows what similar sessions of ours used
- A [follow-up to the pilot](docs/FOLLOW_UP.md) with six harder tasks, two of which fit none of our skills. All 24 runs scored 1.00, so these tasks were too easy as well
- Separate sections on the results page for each set of controlled runs
- Results of the 24-run pilot, with a table of every run and a chart of the cost
- Skills that Claude can start: `visual-polish`, `test-strength`, `root-cause`, and `math-check`
- Skills that only a user can start: `task-brief` and `handoff`
- Practice loading prompts, and a check that every automatic skill has them
- Benchmark runner with a plan, a rehearsal without a model, isolation checks, and spending limits
- Pilot tasks `invoice-discount`, `parking-tests`, and `loans-page`, with hidden checks and reference solutions
- Community benchmark: eight software engineering [topics](community-benchmarks/topics/README.md), one command that compares four conditions, a blind review, and a check that repeats the scores of a submission
- Long-horizon benchmark: two [projects with six stages](docs/LONG_HORIZON.md), for work that spans several sessions
- Two more conditions, with [third-party skills](docs/THIRD_PARTY.md) from fixed versions that are checked by hash
- Long-horizon tasks for `task-brief` and `handoff`, compared with the same request in plain words
- Separate figures for unnecessary activation and overhead, from tasks that fit none of the skills
- Checks that hidden evaluation data never reaches a session
- A [guide for Windows](docs/WINDOWS.md), from installing Ubuntu to opening the report
- A [results page](docs/RESULTS.md) and charts that are written from published files, separately for each track
- Wordmark and an animated, simulated demo, recorded without packages
- Marketplace and plugin manifests for `workflow-lab`
- Repository checks for skill limits, banned settings, links, private data, packages, CI safety, and benchmark run counts
- An install test that confirms existing user settings and `CLAUDE.md` files don't change
- CI for Linux, macOS, and Windows, without credentials
- `benchmark/plan.json`, with the four models and the size of the pilot and full evaluation
- Research, product requirements, architecture, benchmark design, and roadmap
- Contributor guide and instructions for coding agents

### Changed

- The community guide has no fixed number of people and no assigned topics
- Every new session of a long-horizon task starts with empty temporary, home, and settings folders
- The blind review replaces names of skills and models in all files, and not only in the answer
- Paid runs can use the normal sign-in of Claude Code on Linux and WSL2. Sessions get only its access token
- Attempts that don't count keep their cost, reason, and files, also after a crash
- `test-strength` now breaks a copy of the project and never touches the user's files
- CI runs once for each update of a pull request and cancels outdated runs
- Redesigned the README with a simulated side-by-side demo and moved skill examples and setup details to the [guide](docs/GUIDE.md)
- `visual-polish` joined the MVP. Repository research and the optional `workflow-lab-gate` plugin moved to after the first evaluation
- The 300-token limit now covers skill discovery only. Activation has a separate limit, and extra work is measured by the benchmark
- The evaluation covers Opus 5.6, Opus 5.5, Sonnet 5.6, and Sonnet 5.5. It also compares Sonnet 5.6 with the toolkit and plain Opus 5.6
