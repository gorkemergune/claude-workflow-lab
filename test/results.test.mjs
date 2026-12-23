import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { hashResult } from '../scripts/lib/community.mjs'
import { buildResults, checkResults, coldCost, readTracks, summarize } from '../scripts/lib/results.mjs'
import { ownRuns, submission, writeRuns, writeSubmission } from './samples.mjs'

const repository = fileURLToPath(new URL('..', import.meta.url))
const MODEL = 'claude-sonnet-5-6'

let root
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'results-test-'))
  writeFileSync(path.join(root, 'README.md'), '# Sample\n\n<!-- results:start -->\n<!-- results:end -->\n\nEnd\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))

const publish = (track, name, options) => writeRuns(path.join(root, 'benchmark/results', track, name), { track, ...options })
const verify = (...names) => writeFileSync(path.join(root, 'community-benchmarks/verified.json'), JSON.stringify(Object.fromEntries(names.map((name) => [name, hashResult(path.join(root, 'community-benchmarks/results', name))]))))
const figures = (track) => summarize(readTracks(root)[track]).map(({ name, rows }) => [name, ...rows.map(({ letter, correct, total }) => `${letter} ${correct}/${total}`)])

describe('published results', () => {
  test('say that there are none, without any chart', () => {
    const files = buildResults(root)
    assert.match(files['README.md'], /No model has been evaluated/)
    assert.equal(files['README.md'].match(/None yet/g).length, 3)
    assert.match(files['README.md'], /^# Sample\n[\s\S]*\nEnd\n$/)
    for (const [file, content] of Object.entries(files)) if (file.endsWith('.svg')) assert.equal(content, null)
  })
  test('count solved tasks, and never mix models', () => {
    publish('controlled', 'one', { runs: [...ownRuns('a', MODEL, { baseline: 0.9, toolkit: 1 }), ...ownRuns('b', MODEL, { baseline: 1, toolkit: 1 }), ...ownRuns('a', 'claude-opus-5-6', { baseline: 1, toolkit: 0 })] })
    assert.deepEqual(figures('controlled'), [['Opus 5.6, medium effort', 'A 1/1', 'B 0/1'], ['Sonnet 5.6, medium effort', 'A 1/2', 'B 2/2']])
  })
  test('count the stages of long tasks, but not those that broke something', () => {
    const runs = ownRuns('a', MODEL, { baseline: [1, 0.5, 1], toolkit: [1, 1, 1] })
    runs[1].regressions = [{ stage: 3, name: '1: x' }]
    publish('long-horizon', 'one', { runs })
    assert.deepEqual(figures('long-horizon'), [['Sonnet 5.6, medium effort', 'A 2/3', 'B 2/3']])
  })
  test('show every stage and measure of a long run', () => {
    const runs = ownRuns('a', MODEL, { baseline: [1, 0.5, 1], toolkit: [1, 1] })
    const rule = (stage, name, passed) => ({ name: `${stage}: ${name}`, kind: name.startsWith('standing') ? 'new' : 'skill', isRule: name.startsWith('rule') || undefined, passed })
    for (const run of runs) {
      run.usd = 1
      run.plannedStages = 3
      run.stages.forEach((stage, index) => {
        stage.isNewSession = index !== 1
        stage.wallMs = 30_000
        stage.tokens = { output: 1500, firstCached: index * 10_000 }
        stage.checks = [rule(index + 1, 'standing rule: cents', true), rule(index + 1, 'rule: notes', index === 0), { name: '1: standing rule: cents', kind: index ? 'earlier' : 'new', passed: true }]
        stage.structure = { files: 4, lines: 1200, longest: { file: 'a', lines: 300 }, circular: [], repeated: 0.051 }
        if (index === 2) stage.beforeChange = { addedTokens: 12_345, hasReadNote: true }
      })
    }
    runs[0].regressions = [{ stage: 3, name: '1: x' }]
    runs[0].pauses = [{ stage: 3 }]
    publish('long-horizon', 'one', { runs, review: { points: { 'a-baseline': { code: 7, visual: null, architecture: 6, handoff: 5 } } } })
    const page = buildResults(root)['docs/RESULTS.md']
    assert.match(page, /\| 2-stage \| 0\.50 \/ 1\.00 \| 0 \/ 0 \| 30 s \/ 30 s \| 1,500 \/ 1,500 \|/)
    assert.match(page, /\| 3-stage \| 1\.00 \/ not reached \| 1 \/ not reached \|/)
    assert.match(page, /kept, same session \| 4 of 5 \/ 4 of 5 \|[\s\S]*after a new session \| 1 of 2 \/ 0 of 0 \|/)
    assert.match(page, /read the notes before their first change \| 1 of 1 \/ 0 of 0 \|[\s\S]*by each new session \| 12,345 \/ — \|/)
    assert.match(page, /longest file \| 4, 1,200, 300 \/ 4, 1,200, 300 \|[\s\S]*repeated lines \| 0, 5% \/ 0, 5% \|/)
    assert.match(page, /architecture, 0 to 8 points \| 6 \/ — \|/)
    assert.match(page, /Stopped, and continued later with a new session: A\./)
    assert.match(page, /There is one run for each/)
  })
  test('count what every new session found in the cache', () => {
    const tokens = (firstCached) => ({ tokens: { firstCached } })
    const run = { model: MODEL, usd: 1, tokens: { firstCached: 10_000 } }
    const stages = [{ isNewSession: true, ...tokens(10_000) }, { isNewSession: false, ...tokens(99_000) }, { isNewSession: true, ...tokens(5_000) }]
    const [short, all] = [coldCost(run), coldCost({ ...run, stages })]
    assert.ok(Math.abs((all - 1) / (short - 1) - 1.5) < 1e-9)
    assert.equal(coldCost({ ...run, stages: [...stages, { isNewSession: true, tokens: {} }] }), coldCost({ ...run, tokens: {} }), 'not known')
  })
  test('show only confirmed community results, in their own section', () => {
    writeSubmission(root, '2030-01-15-one', submission(MODEL))
    const other = submission(MODEL)
    other.topics[0].runs.toolkit.score = 0.5
    writeSubmission(root, '2030-01-15-two', other)
    verify('2030-01-15-one')
    assert.deepEqual(figures('community'), [['Sonnet 5.6, medium effort', 'A 2/2', 'B 2/2', 'C 2/2']])
    publish('controlled', 'one', { runs: ownRuns('a', MODEL, { baseline: 0, toolkit: 0 }) })
    const files = buildResults(root)
    const [controlled, community] = ['controlled', 'community'].map((track) => files[`docs/assets/results-${track}-light.svg`])
    assert.match(controlled, /0 of 1/)
    assert.doesNotMatch(controlled, /of 2|third-party/)
    assert.match(community, /2 of 2/)
    assert.equal(files['docs/assets/results-long-horizon-light.svg'], null)
    assert.ok(files['README.md'].indexOf('**Controlled.**') < files['README.md'].indexOf('**Community.**'))
  })
  test('show what the toolkit costs where none of our skills fits', () => {
    const task = path.join(root, 'community-benchmarks/topics/testing-shipping/task.json')
    mkdirSync(path.dirname(task), { recursive: true })
    writeFileSync(task, '{ "skill": null }')
    const result = submission(MODEL)
    result.topics[1].runs.toolkit.skillsLoaded = ['workflow-lab:test-strength']
    result.topics[1].runs['third-party'].skillsLoaded = ['superpowers:writing-plans']
    writeSubmission(root, '2030-01-15-one', result)
    verify('2030-01-15-one')
    const page = buildResults(root)['docs/RESULTS.md']
    assert.match(page, /tasks that fit none of our skills/)
    assert.match(page, /\| B: With Workflow Lab \| 1 of 1 \|/)
    assert.match(page, /\| A: Claude Code \| Not installed \|/)
    assert.match(page, /\| C: With third-party skills \| Not installed \|/)
  })
  test('leave out a condition that was used for only some of the tasks', () => {
    const result = submission(MODEL)
    result.topics[0].runs.combined = result.topics[0].runs.toolkit
    writeSubmission(root, '2030-01-15-one', result)
    verify('2030-01-15-one')
    assert.equal(figures('community')[0].length, 4) // the name, A, B, and C
  })
  test('show every run of a small benchmark, and say when the tasks were too easy', () => {
    const runs = (scores) => ownRuns('a', MODEL, scores).map((run, index) => ({ ...run, usd: 0.1 + index / 5, tokens: { ...run.tokens, firstCached: index * 10_000 }, skill: { expected: 'root-cause', loaded: [], isActivated: index === 1 } }))
    publish('controlled', 'one', { runs: runs({ baseline: 1, toolkit: 1 }) })
    const files = buildResults(root)
    assert.match(files['docs/RESULTS.md'], /\| `a` \| Sonnet 5\.6 \| 1\.00 \/ 1\.00 \| 60 s \/ 60 s \| 1 \/ 1 \| \$0\.10 \/ \$0\.34 \| `root-cause`: yes \|/)
    assert.match(files['README.md'], /too easy to tell the conditions apart/)
    assert.match(files['docs/assets/results-controlled-cost-light.svg'], /can be chance[\s\S]*\$0\.10 \/ \$0\.34/, 'as if the cache had been empty')
    publish('controlled', 'one', { runs: runs({ baseline: 0.5, toolkit: 1 }) })
    assert.doesNotMatch(buildResults(root)['README.md'], /too easy/)
    publish('controlled', 'two', { runs: runs({ baseline: 1, toolkit: 1 }) })
    assert.equal(buildResults(root)['docs/assets/results-controlled-cost-light.svg'], null, 'several trials need averages')
  })
  test('keep the pilot and the follow-up apart, and show unnecessary activation', () => {
    const measured = (task, scores, expected) => ownRuns(task, MODEL, scores).map((run) => ({ ...run, usd: 0.1, tokens: { ...run.tokens, firstCached: 0 }, skill: { expected, loaded: run.arm === 'toolkit' ? ['test-strength'] : [], isActivated: run.arm === 'toolkit' && expected !== null } }))
    publish('controlled', '2030-01-15-pilot', { runs: measured('a', { baseline: 1, toolkit: 1 }, 'test-strength') })
    const before = buildResults(root)
    publish('controlled', '2030-01-15-harder', { set: 'follow-up', runs: [...measured('b', { baseline: 0.5, toolkit: 0.7 }, 'test-strength'), ...measured('c', { baseline: 1, toolkit: 0.9 }, null)] })
    const files = buildResults(root)
    for (const name of ['results-controlled-light.svg', 'results-controlled-cost-light.svg']) assert.equal(files[`docs/assets/${name}`], before[`docs/assets/${name}`], 'the pilot stays as it was')
    assert.match(files['docs/assets/results-controlled-follow-up-light.svg'], /1 of 2[\s\S]*0 of 2/)
    assert.match(files['docs/assets/results-controlled-follow-up-cost-light.svg'], />b<[\s\S]*>c</)
    const page = files['docs/RESULTS.md']
    assert.match(page, /### Controlled: every run[\s\S]*## Controlled, follow-up\n[\s\S]*### Controlled, follow-up: every run/)
    assert.match(page, /\| `c` \| Sonnet 5\.6 \| 1\.00 \/ 0\.90 \|.* None fits, but one loaded \|/)
    assert.match(page, /### Controlled, follow-up: tasks that fit none[\s\S]*\| B: With Workflow Lab \| 1 of 1 \|/)
    assert.doesNotMatch(page, / of 3 /)
    assert.match(files['README.md'], /\[2 published\][\s\S]*\*\*Controlled, follow-up\.\*\*[\s\S]*nothing yet[\s\S]*loaded in 1 of 1 sessions\. Where none fits, one of our skills loaded in 1 of 1\./)
    assert.doesNotMatch(files['README.md'], /Controlled, pilot|results-controlled-light/)
  })
  test('refuse rehearsals, unfinished runs, and the wrong track', () => {
    const runs = ownRuns('a', MODEL, { baseline: 1, toolkit: 1 })
    for (const [options, pattern] of [[{ mode: 'mock' }, /rehearsal/], [{ plannedRuns: 24 }, /isn't finished/], [{ track: 'long-horizon' }, /belongs to/]]) {
      publish('controlled', 'one', { runs, ...options })
      assert.match(checkResults(root)[0].message, pattern)
    }
  })
  test('are checked against what the documents say', () => {
    const write = () => {
      for (const [file, content] of Object.entries(buildResults(root))) {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
        if (content !== null) writeFileSync(path.join(root, file), content)
      }
    }
    publish('controlled', 'one', { runs: ownRuns('a', MODEL, { baseline: 0, toolkit: 1 }) })
    write()
    assert.deepEqual(checkResults(root), [])
    const chart = path.join(root, 'docs/assets/results-controlled-dark.svg')
    writeFileSync(chart, readFileSync(chart, 'utf8').replace('0 of 1', '1 of 1'))
    assert.deepEqual(checkResults(root).map(({ file }) => file), ['docs/assets/results-controlled-dark.svg'])
  })
})

test('the repository has no invented results', () => {
  const tracks = readTracks(repository)
  for (const [track, runs] of Object.entries(tracks)) for (const { source } of runs) assert.ok(existsSync(path.join(repository, source)), `${track}: ${source}`)
  if (Object.values(tracks).every((runs) => !runs.length)) assert.match(readFileSync(path.join(repository, 'README.md'), 'utf8'), /No model has been evaluated with these skills yet/)
})
