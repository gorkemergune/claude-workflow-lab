import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkCommunity, checkResult, matchSchema } from '../scripts/lib/community.mjs'

const repository = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => JSON.parse(readFileSync(path.join(repository, file), 'utf8'))
const TODAY = new Date('2030-01-15T12:00:00Z')
const NAME = '2030-01-15-sample.json'

// Placeholder values that only have the right form. They aren't measurements.
const run = { correct: 'yes', testsPassed: 1, testsFailed: 0, wallSeconds: 1, apiSeconds: 1, tokens: null }
const task = () => ({ summary: 'a', successCheck: '`npm test` passes', expectedSkill: 'none', firstRun: 'baseline', baseline: { ...run }, toolkit: { ...run, skillsLoaded: ['root-cause'] } })
const sample = () => ({
  $schema: '../schema.json',
  date: '2030-01-15',
  os: 'linux',
  claudeCode: '1.2.3',
  toolkitCommit: 'a'.repeat(40),
  model: read('benchmark/plan.json').models[0].id,
  effort: 'medium',
  isProjectContributor: false,
  projects: [{ description: 'b', tasks: [task()] }, { description: 'c', tasks: [task()] }],
  feedback: { helped: 'Nothing', gotInTheWay: 'Nothing' },
})

let root
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'community-test-'))
  for (const file of ['community-benchmarks/schema.json', 'community-benchmarks/template.json', 'benchmark/plan.json', 'plugins/workflow-lab/skills']) cpSync(path.join(repository, file), path.join(root, file), { recursive: true })
  mkdirSync(path.join(root, 'community-benchmarks/results'))
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))

const problems = (change = () => {}, name = NAME) => {
  const result = sample()
  change(result)
  const file = path.join(root, 'community-benchmarks/results', name)
  writeFileSync(file, JSON.stringify(result, null, 2))
  return checkResult(root, file, TODAY).map(({ message }) => message)
}
const assertProblem = (pattern, ...input) => {
  const found = problems(...input)
  assert.equal(found.length, 1, `expected one problem, got:\n${found.join('\n')}`)
  assert.match(found[0], pattern)
}

describe('community results', () => {
  test('accepts a complete result, with and without token counts', () => {
    assert.deepEqual(problems(), [])
    assert.deepEqual(problems((result) => (result.projects[0].tasks[0].baseline.tokens = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 })), [])
  })
  test('needs two or three projects', () => {
    assertProblem(/projects: needs at least 2/, (result) => result.projects.pop())
    assertProblem(/projects: has more than 3/, (result) => result.projects.push(result.projects[0], result.projects[0]))
  })
  test('needs both runs', () => assertProblem(/tasks\[0\]\.baseline: is missing/, (result) => delete result.projects[0].tasks[0].baseline))
  test('has no place for code, logs, or different conditions', () => {
    assertProblem(/log: isn't part of the format/, (result) => (result.projects[0].tasks[0].log = 'x'))
    assertProblem(/toolkit\.model: isn't part of the format/, (result) => (result.projects[0].tasks[0].toolkit.model = 'x'))
    assertProblem(/longer than 400/, (result) => (result.feedback.helped = 'x'.repeat(401)))
    assertProblem(/right form/, (result) => (result.feedback.helped = 'line\nline'))
  })
  test('reports private data', () => {
    const slash = '/'
    for (const [text, pattern] of [
      [`${slash}Users${slash}someone/app`, /personal folder/],
      [`someone@${'example.com'}`, /email/],
      [`ghp_${'a'.repeat(36)}`, /key or token/],
      [`-----BEGIN${' PRIVATE KEY'}`, /key or token/],
      ['see https://intranet.example', /a link/],
    ]) {
      assertProblem(pattern, (result) => (result.feedback.helped = text))
    }
  })
  test('accepts only models and skills that exist', () => {
    assertProblem(/model: use one of/, (result) => (result.model = 'claude-unknown-1'))
    assertProblem(/right form/, (result) => (result.model = 'opus'))
    assertProblem(/expectedSkill: use one of/, (result) => (result.projects[1].tasks[0].expectedSkill = 'other'))
    assertProblem(/skillsLoaded: other isn't a skill/, (result) => (result.projects[1].tasks[0].toolkit.skillsLoaded = ['other']))
  })
  test('checks the date and the file name', () => {
    assertProblem(/name the file/, undefined, '2030-01-14-sample.json')
    assertProblem(/in the future/, (result) => (result.date = '2030-02-15'), '2030-02-15-sample.json')
    assertProblem(/no such day/, (result) => (result.date = '2029-02-30'), '2029-02-30-sample.json')
  })
  test('allows no other files', () => {
    writeFileSync(path.join(root, 'community-benchmarks/results/session.jsonl'), '')
    assert.match(checkCommunity(root)[0].message, /isn't allowed here/)
  })
})

describe('community template', () => {
  const template = read('community-benchmarks/template.json')
  const schema = read('community-benchmarks/schema.json')

  test('has every field, and can be sent only when it is filled in', () => {
    const found = matchSchema(template, schema)
    assert.ok(found.length > 20)
    for (const problem of found) assert.match(problem, /fill this in/)
  })
  test('has room for every skill', () => {
    assert.ok(readdirSync(path.join(repository, 'plugins/workflow-lab/skills')).length <= schema.$defs.toolkitRun.properties.skillsLoaded.maxItems)
  })
  test('refuses schema rules that the script would ignore', () => assert.throws(() => matchSchema('a', { format: 'date' }), /doesn't support/))
})
