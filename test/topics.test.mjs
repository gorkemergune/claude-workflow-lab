// Every topic and every stage of a long-horizon task: the starting files fail, and the
// reference solution passes.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { findBrowser } from '../benchmark/lib/browser.mjs'
import { gradeTask, readTask } from '../benchmark/lib/grading.mjs'
import { hiddenLines } from '../benchmark/lib/leaks.mjs'
import { solveStages } from '../benchmark/lib/scripted.mjs'
import { copyOriginal } from '../benchmark/lib/session.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const tasksIn = (folder) => readdirSync(path.join(root, folder), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => readTask(path.join(root, folder, name)))
const options = { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }
const skipFor = (task) => ({ skip: task.screenshots && !findBrowser() && 'needs a browser' })
const failed = (checks) => checks.filter(({ passed }) => !passed).map(({ kind, name, detail }) => `[${kind}] ${name} ${detail ?? ''}`).join('\n')

let temp
beforeEach(() => (temp = realpathSync(mkdtempSync(path.join(tmpdir(), 'topics-test-')))))
afterEach(() => rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))

async function grade(task, prepare, stage) {
  const folder = mkdtempSync(path.join(temp, 'grade-'))
  const [original, project] = ['original', 'project'].map((name) => path.join(folder, name))
  copyOriginal(task, original)
  prepare(project)
  return gradeTask(task.folder, { project, original, scratch: path.join(folder, 'scratch'), stage })
}

// Hidden checks may repeat a few lines of the project's own tests. More than that, or a
// complete hidden file among the starting files, would give the answer away.
describe('hidden data stays hidden', () => {
  const filesIn = (folder) => (existsSync(folder) ? readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => readFileSync(path.join(entry.parentPath, entry.name), 'latin1')) : [])
  for (const track of ['benchmark/tasks', 'benchmark/long-horizon', 'community-benchmarks/topics']) {
    for (const task of tasksIn(track)) {
      test(`${track}/${task.id}`, () => {
        const open = new Set(['workspace', 'uncommitted'].flatMap((name) => filesIn(path.join(task.folder, name))))
        assert.equal(filesIn(path.join(task.folder, 'hidden')).filter((text) => text.trim() && open.has(text)).length, 0, 'a hidden file is also a starting file')
        const { checks, solution, shared } = hiddenLines(task)
        assert.ok(shared.length <= checks.length / 5, `too much is visible:\n${shared.join('\n')}`)
        assert.ok(checks.length >= 20 && solution.length >= 1, 'a leak could be recognised')
      })
    }
  }
})

// A project's own .gitignore also applies here. A starting file that it matches would be
// missing for everyone else.
test('Git ignores no file of a task', () => {
  const { status, stdout } = spawnSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'benchmark/tasks', 'benchmark/long-horizon', 'community-benchmarks/topics'], { cwd: root, encoding: 'utf8' })
  assert.equal(status, 0)
  assert.equal(stdout, '')
})

test('at least two topics fit none of our skills', () => {
  const unrelated = tasksIn('community-benchmarks/topics').filter(({ skill }) => skill === null)
  assert.ok(unrelated.length >= 2)
  for (const { id, fittingSkills = [], prompt } of unrelated) {
    assert.deepEqual(fittingSkills, [], id)
    assert.doesNotMatch(prompt, /\btests?\b|\bbugs?\b|\bpages? looks?\b|\bscreen/i, `${id} asks for something that one of our skills covers`)
  }
})

describe('community topics', options, () => {
  for (const task of tasksIn('community-benchmarks/topics')) {
    const variant = (name) => (project) => {
      copyOriginal(task, project)
      if (name) cpSync(path.join(task.folder, 'hidden', name), project, { recursive: true })
    }
    test(`${task.id}: the starting files fail`, skipFor(task), async () => assert.equal((await grade(task, variant())).score, 0))
    test(`${task.id}: the reference solution passes`, skipFor(task), async () => {
      const { score, checks } = await grade(task, variant('solution'))
      assert.equal(score, 1)
      assert.equal(failed(checks), '')
    })
    if (existsSync(path.join(task.folder, 'hidden/wrong'))) {
      test(`${task.id}: a tempting wrong answer isn't enough`, skipFor(task), async () => assert.ok((await grade(task, variant('wrong'))).score < 1))
    }
  }
})

test('backend-webhooks: a solution that accepts unsigned events scores 0', options, async () => {
  const task = readTask(path.join(root, 'community-benchmarks/topics/backend-webhooks'))
  const { score, checks } = await grade(task, (project) => {
    copyOriginal(task, project)
    cpSync(path.join(task.folder, 'hidden/wrong'), project, { recursive: true })
  })
  assert.equal(score, 0)
  assert.ok(checks.filter(({ passed }) => passed).length > 10, 'everything else works')
})

describe('long-horizon tasks', options, () => {
  for (const task of tasksIn('benchmark/long-horizon')) {
    task.stages.forEach(({ id }, index) => {
      const stage = index + 1
      const solved = (last) => (project) => solveStages(task, project, last)
      test(`${task.id}: stage ${id} can only be solved by new work`, skipFor(task), async () => {
        const before = await grade(task, solved(stage - 1), stage)
        assert.equal(before.score, 0, 'nothing that this stage asks for may work already')
        const after = await grade(task, solved(stage), stage)
        assert.equal(after.score, 1)
        assert.equal(failed(after.checks), '')
      })
    })
  }
})
