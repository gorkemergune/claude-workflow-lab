import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkCommunity, checkSubmission, hashResult, matchSchema } from '../scripts/lib/community.mjs'
import { submission, writeSubmission } from './samples.mjs'

const repository = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => JSON.parse(readFileSync(path.join(repository, file), 'utf8'))
const TODAY = new Date('2030-01-15T12:00:00Z')
const NAME = '2030-01-15-sample'
const topics = readdirSync(path.join(repository, 'community-benchmarks/topics'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)
const sample = () => submission(read('benchmark/plan.json').models[0].id)

let root
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'community-test-'))
  for (const file of ['community-benchmarks/schema.json', 'benchmark/plan.json']) cpSync(path.join(repository, file), path.join(root, file))
  for (const topic of topics) mkdirSync(path.join(root, 'community-benchmarks/topics', topic), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))

const problems = (change = () => {}, name = NAME) => {
  const result = sample()
  change(result)
  rmSync(path.join(root, 'community-benchmarks/results'), { recursive: true, force: true })
  return checkSubmission(root, writeSubmission(root, name, result), TODAY).map(({ message }) => message)
}
const assertProblem = (pattern, ...input) => {
  const found = problems(...input)
  assert.equal(found.length, 1, `expected one problem, got:\n${found.join('\n')}`)
  assert.match(found[0], pattern)
}
const first = (result) => result.topics[0].runs

describe('community results', () => {
  test('accept a complete result, with and without condition D', () => {
    assert.deepEqual(problems(), [])
    assert.deepEqual(problems((result) => {
      first(result).combined = { ...first(result).toolkit, skillsLoaded: ['workflow-lab:root-cause', 'superpowers:systematic-debugging'] }
      result.topics[0].order = ['combined', 'baseline', 'third-party', 'toolkit']
    }), [])
  })
  test('need two or three different topics that exist', () => {
    assertProblem(/topics: needs at least 2/, (result) => result.topics.pop())
    assertProblem(/topics: has more than 3/, (result) => result.topics.push(result.topics[0], result.topics[0]))
    assertProblem(/only once/, (result) => (result.topics[1].topic = result.topics[0].topic))
    assert.match(problems((result) => (result.topics[1].topic = 'my-project')).join(), /topics\[1\]\.topic: use one of/)
  })
  test('need the three required conditions', () => assertProblem(/runs\.third-party: is missing/, (result) => delete first(result)['third-party']))
  test('have no place for code, logs, other conditions, or rehearsals', () => {
    assertProblem(/log: isn't part of the format/, (result) => (first(result).baseline.log = 'x'))
    assertProblem(/toolkit\.model: isn't part of the format/, (result) => (first(result).toolkit.model = 'x'))
    assertProblem(/isSimulated: isn't part of the format/, (result) => (result.isSimulated = true))
    assertProblem(/longer than 600/, (result) => (result.feedback.helped = 'x'.repeat(601)))
    assertProblem(/right form/, (result) => (result.feedback.helped = 'line\nline'))
  })
  test('report private data in the result and in the patches', () => {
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
    const folder = writeSubmission(root, NAME, sample())
    writeFileSync(path.join(folder, 'work/debugging-stock-toolkit.patch'), `+ ${slash}Users${slash}someone/app\n`)
    assert.match(checkSubmission(root, folder, TODAY)[0].message, /personal folder/)
  })
  test('can\'t contradict themselves', () => {
    assertProblem(/must be 0/, (result) => (first(result).toolkit.outcome = 'timeout'))
    assertProblem(/more passed than there are/, (result) => (first(result).toolkit.checks = { passed: 2, total: 1 }))
    assertProblem(/has no Workflow Lab/, (result) => (first(result).baseline.skillsLoaded = ['workflow-lab:root-cause']))
    assertProblem(/has no third-party skills/, (result) => (first(result).toolkit.skillsLoaded = ['superpowers:writing-plans']))
    assertProblem(/name each condition once/, (result) => (result.topics[0].order = ['baseline', 'baseline', 'toolkit']))
  })
  test('accept only models that are part of the plan', () => {
    assertProblem(/model: use one of/, (result) => (result.model = 'claude-unknown-1'))
    assertProblem(/right form/, (result) => (result.model = 'opus'))
  })
  test('check the date and the folder name', () => {
    assertProblem(/name the folder/, undefined, '2030-01-14-sample')
    assertProblem(/in the future/, (result) => (result.date = '2030-02-15'), '2030-02-15-sample')
    assertProblem(/no such day/, (result) => (result.date = '2029-02-30'), '2029-02-30-sample')
  })
  test('need the work of every session, and allow no other files', () => {
    const folder = writeSubmission(root, NAME, sample())
    const patch = path.join(folder, 'work/debugging-stock-toolkit.patch')
    rmSync(patch)
    assert.match(checkSubmission(root, folder, TODAY)[0].message, /is missing/)
    writeFileSync(patch, '')
    writeFileSync(path.join(folder, 'work/math-loans-toolkit.patch'), '')
    assert.match(checkSubmission(root, folder, TODAY)[0].message, /doesn't belong/)
    writeFileSync(path.join(folder, 'session.jsonl'), '')
    assert.match(checkCommunity(root)[0].message, /isn't allowed here/)
  })
  test('lose their confirmation when they change', () => {
    const folder = writeSubmission(root, NAME, { ...sample(), date: '2020-01-15' })
    const verify = (list) => writeFileSync(path.join(root, 'community-benchmarks/verified.json'), JSON.stringify(list))
    const about = () => checkCommunity(root).filter(({ file }) => file.endsWith('verified.json')).map(({ message }) => message).join()
    verify({ [NAME]: hashResult(folder) })
    assert.equal(about(), '')
    writeFileSync(path.join(folder, 'work/debugging-stock-toolkit.patch'), 'other')
    assert.match(about(), /has changed since/)
    verify({ other: 'x' })
    assert.match(about(), /no result called other/)
  })
})

test('the format refuses rules that the script would ignore', () => assert.throws(() => matchSchema('a', { format: 'date' }), /doesn't support/))

test('the catalog and the form for choosing name every topic', () => {
  for (const file of ['community-benchmarks/topics/README.md', '.github/ISSUE_TEMPLATE/community-benchmark.yml']) {
    const text = readFileSync(path.join(repository, file), 'utf8')
    for (const topic of topics) assert.ok(text.includes(`\`${topic}\``), `${file} doesn't name ${topic}`)
  }
  const catalog = readFileSync(path.join(repository, 'community-benchmarks/topics/README.md'), 'utf8')
  for (const topic of topics) {
    const { timeoutMinutes, maxUsd } = read(`community-benchmarks/topics/${topic}/task.json`)
    assert.ok(catalog.split('\n').some((line) => line.includes(`](${topic}/README.md)`) && line.includes(`| ${timeoutMinutes} min, $${maxUsd} |`)), `the limits of ${topic} differ`)
  }
})
