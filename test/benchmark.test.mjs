import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { findBrowser } from '../benchmark/lib/browser.mjs'
import { gradeTask, readTask } from '../benchmark/lib/grading.mjs'
import { startMockApi } from '../benchmark/lib/mock-api.mjs'
import { createRuns, estimatePilot, seededRandom, shuffle } from '../benchmark/lib/plan.mjs'
import { report } from '../benchmark/lib/report.mjs'
import { showsNothingFrom } from '../benchmark/lib/scripted.mjs'
import { readRequest } from '../benchmark/lib/screenshots.mjs'
import { command, copyOriginal, redact, settings, watchFiles } from '../benchmark/lib/session.mjs'
import { comparableRequest, conditions, measure, parseEvents } from '../benchmark/lib/stream.mjs'

const benchmark = fileURLToPath(new URL('../benchmark/', import.meta.url))
const plan = JSON.parse(readFileSync(path.join(benchmark, 'plan.json'), 'utf8'))
const tasks = plan.pilot.tasks.map((id) => readTask(path.join(benchmark, 'tasks', id)))
const runs = createRuns(plan, tasks)

let temp
beforeEach(() => (temp = realpathSync(mkdtempSync(path.join(tmpdir(), 'benchmark-test-')))))
afterEach(() => rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))

describe('plan', () => {
  test('covers every combination once', () => {
    assert.equal(runs.length, plan.pilot.runs)
    assert.equal(new Set(runs.map(({ task, model, arm }) => [task, model, arm].join())).size, 4 * 2 * 3)
  })
  test('runs both arms of a pair back to back', () => {
    for (let i = 0; i < runs.length; i += 2) {
      assert.deepEqual([runs[i].task, runs[i].model], [runs[i + 1].task, runs[i + 1].model])
      assert.notEqual(runs[i].arm, runs[i + 1].arm)
    }
  })
  test('has the same order for the same seed only', () => {
    assert.deepEqual(createRuns(plan, tasks), runs)
    assert.notDeepEqual(shuffle([1, 2, 3, 4, 5, 6, 7, 8], seededRandom(1)), shuffle([1, 2, 3, 4, 5, 6, 7, 8], seededRandom(2)))
  })
  test('estimates more for the toolkit and stays under the limits', () => {
    const { total, limit } = estimatePilot(plan, tasks, runs)
    const [low, expected, high] = ['low', 'expected', 'high'].map((size) => total(size).usd)
    assert.ok(low < expected && expected < high && high < limit)
    assert.ok(total('expected', ({ arm }) => arm === 'toolkit').usd > total('expected', ({ arm }) => arm === 'baseline').usd)
  })
})

describe('session', () => {
  const session = { settings: '/s/settings.json' }
  const options = { model: 'model-a', effort: 'medium', prompt: 'Fix it', maxUsd: 1 }

  test('gives both arms the same command apart from the plugin', () => {
    const baseline = command(session, options)
    assert.deepEqual(command({ ...session, plugin: '/s/plugin' }, options), [...baseline, '--plugin-dir=/s/plugin'])
    assert.ok(!baseline.some((argument) => /bypass|dangerously/.test(argument)))
  })
  test('closes the sandbox', () => {
    const { permissions, sandbox } = settings()
    assert.ok(permissions.blockReadsOutsideWorkingDirectories && permissions.blockWritesOutsideWorkingDirectories)
    assert.ok(sandbox.enabled && sandbox.failIfUnavailable && !sandbox.allowUnsandboxedCommands)
    assert.deepEqual([sandbox.network.allowedDomains, sandbox.network.strictAllowlist], [[], true])
    assert.ok(sandbox.filesystem.denyRead.some((folder) => benchmark.startsWith(folder)))
  })
  test('notices a file that was changed and restored', async () => {
    writeFileSync(path.join(temp, 'a.txt'), 'one')
    writeFileSync(path.join(temp, 'b.txt'), 'one')
    const watched = watchFiles(temp, ['a.txt', 'b.txt'])
    writeFileSync(path.join(temp, 'a.txt'), 'two')
    await wait(300)
    writeFileSync(path.join(temp, 'a.txt'), 'one')
    assert.deepEqual(watched.stop(), ['a.txt'])
  })
  test('removes credentials and personal paths from results', () => {
    const text = redact(`key-123 in ${temp}/x and ${benchmark}`, { base: temp }, ['key-123'])
    assert.equal(text.replaceAll('\\', '/'), '<credential> in <session>/x and <repository>/benchmark/')
  })
})

describe('measurements', () => {
  const answer = (id, name, input, model = 'model-a') => ({ type: 'assistant', message: { model, usage: { input_tokens: 5, cache_creation_input_tokens: 90, cache_read_input_tokens: 5 }, content: [{ type: 'tool_use', id, name, input }] } })
  const start = { type: 'system', subtype: 'init', model: 'model-a', claude_code_version: '1.2.3', tools: ['Read', 'Bash'], skills: ['verify', 'workflow-lab:root-cause'], plugins: [{ name: 'workflow-lab' }] }
  const result = { type: 'result', subtype: 'success', is_error: false, num_turns: 2, total_cost_usd: 0.5, duration_api_ms: 40, modelUsage: { 'model-a': { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 }, small: { inputTokens: 10 } } }
  const measured = (...events) => measure(events, { model: 'model-a', skill: 'root-cause' })

  test('counts tokens over all models and each tool call once', () => {
    const call = answer('t1', 'Bash', {})
    const { tokens, toolCalls, usd } = measured(start, call, call, answer('t2', 'Read', {}), result)
    assert.deepEqual(tokens, { input: 11, cacheWrite: 4, cacheRead: 3, output: 2, firstRequest: 100 })
    assert.deepEqual([toolCalls, usd], [{ total: 2, byTool: { Bash: 1, Read: 1 } }, 0.5])
  })
  test('uses the last result, because its totals include earlier ones', () => {
    const { usd, turns } = measured(start, result, { ...result, num_turns: 1, total_cost_usd: 0.7 })
    assert.deepEqual([usd, turns], [0.7, 3])
  })
  test('tells the expected skill from other skills', () => {
    const { skill } = measured(start, answer('t1', 'Skill', { skill: 'verify' }), answer('t2', 'Skill', { skill: 'workflow-lab:math-check' }), result)
    assert.deepEqual(skill, { expected: 'root-cause', loaded: ['math-check'], isActivated: false, others: ['verify'] })
    assert.ok(measured(start, answer('t1', 'Skill', { skill: 'workflow-lab:root-cause' }), result).skill.isActivated)
  })
  test('recognises how a session ended', () => {
    assert.equal(measured(start, result).outcome, 'completed')
    assert.equal(measured(start, { ...result, subtype: 'error_max_budget_usd', is_error: true }).outcome, 'budget')
    assert.equal(measured(start, { ...result, is_error: true }).outcome, 'service-error')
    assert.equal(measured(start).outcome, 'no-result')
  })
  test('compares conditions without the plugin', () => {
    const baseline = { ...start, skills: ['verify'], plugins: [], tools: ['Bash', 'Read'] }
    assert.deepEqual(conditions([start]), conditions([baseline]))
    assert.notDeepEqual(conditions([start]), conditions([{ ...baseline, tools: ['Bash'] }]))
  })
  test('ignores lines that are not events', () => assert.equal(parseEvents('warning\n{"type":"result"}\n\n').length, 1))
})

test('the fake API answers with the scripted steps', async () => {
  const api = await startMockApi([{ name: 'Bash', input: { command: 'ls' } }])
  try {
    const ask = async (messages) => (await fetch(`${api.url}/v1/messages`, { method: 'POST', body: JSON.stringify({ model: 'model-a', tools: [{}], messages }) })).text()
    assert.match(await ask([{ role: 'user', content: 'Hello' }]), /"name":"Bash".*partial_json":"\{\\"command\\":\\"ls\\"\}/s)
    assert.match(await ask([{ role: 'user', content: [{ type: 'tool_result' }] }]), /scripted answer.*end_turn/s)
  } finally {
    await api.stop()
  }
})

describe('report', () => {
  const run = { ...runs[0], title: '<b>Title</b>', skill: { expected: 'root-cause', isActivated: true }, outcome: 'completed', score: 1, checks: [{ name: 'a & b', passed: true }, { name: 'c', passed: false }], tokens: { input: 1, cacheWrite: 2, cacheRead: 3, output: 4 }, toolCalls: { total: 1 }, usd: 0.1, wallMs: 1000, protectedFiles: { changed: [] } }
  const page = (mode) => report({ meta: { mode, startedAt: '2026-01-01T00:00:00Z', claudeCode: '1', effort: 'medium', commit: 'abcdef123', plannedRuns: 24 }, runs: [run] })

  test('labels simulated runs and never shows a cost for them', () => {
    assert.match(page('mock'), /<h1>Simulated run<\/h1>/)
    assert.match(page('mock'), /The API was simulated/)
    assert.doesNotMatch(page('mock'), /\$\d/)
    assert.match(page('paid'), /\$0\.10/)
    assert.doesNotMatch(page('paid'), /imulated/)
  })
  test('names the skill and the failed checks', () => {
    assert.match(page('paid'), /Tests <code>root-cause<\/code>/)
    assert.match(page('paid'), /failed “c”</)
    assert.match(page('paid'), /1 of 2 checks passed/)
    assert.doesNotMatch(page('paid'), /\[object|undefined/)
  })
  test('escapes text', () => {
    assert.match(page('mock'), /&lt;b&gt;Title/)
    assert.match(page('mock'), /a &amp; b/)
  })
})

test('a closed folder may be refused or look empty, but must not show its content', () => {
  const folder = mkdtempSync(path.join(temp, 'closed-'))
  writeFileSync(path.join(folder, 'private.txt'), '')
  const isOk = showsNothingFrom(folder)
  assert.ok(isOk('ls: Operation not permitted'))
  assert.ok(isOk(''))
  assert.ok(!isOk('other.txt\nprivate.txt\n'))
})

describe('comparison of the two arms', () => {
  const compare = (arm, text, extra = {}) => comparableRequest({ system: 'x', tools: [], messages: [{ role: 'user', content: text }], ...extra }, { base: '/s-1', repository: '/code/claude-workflow-lab', arm })
  const baseline = compare('baseline', 'Hello\nclosed: /code/claude-workflow-lab, and 205 more (truncated)')
  test('ignores what the plugin adds', () => {
    assert.deepEqual(compare('toolkit', 'Hello\n- workflow-lab:root-cause\nclosed: /code/claude-workflow-lab, and 206 more (truncated)'), baseline)
  })
  test('notices everything else', () => {
    for (const text of ['Hello!\nclosed: /code/claude-workflow-lab, and 206 more (truncated)', 'Hello\nclosed: /code/claude-workflow-lab, and 207 more (truncated)', 'Hello\nclosed: /code, and 206 more (truncated)']) {
      assert.notEqual(compare('toolkit', text).messages, baseline.messages)
    }
    assert.notEqual(compare('toolkit', 'Hello', { system: 'y' }).system, baseline.system)
  })
})

describe('screenshot requests', () => {
  const request = (content) => {
    const file = path.join(temp, 'a.request.json')
    writeFileSync(file, JSON.stringify({ page: 'index.html', width: 360, height: 800, ...content }))
    return () => readRequest(file)
  }
  test('accept a page in the workspace', () => assert.deepEqual(request({})(), { page: 'index.html', width: 360, height: 800, press: [] }))
  test('refuse anything else', () => {
    for (const page of ['file:///etc/passwd', 'http://example.com', '/etc/passwd', '//example.com']) assert.throws(request({ page }), /name a page/)
    assert.throws(request({ width: 10 }), /--width/)
    assert.throws(request({ press: 'Tab' }), /--press/)
  })
  test('refuse a link', { skip: process.platform === 'win32' && 'links need extra rights on Windows' }, () => {
    symlinkSync('/etc/hosts', path.join(temp, 'b.request.json'))
    assert.throws(() => readRequest(path.join(temp, 'b.request.json')), /must be a file/)
  })
})

// The runner works on macOS and Linux only, like Claude Code's sandbox.
describe('tasks', { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }, () => {
  async function gradeWith(task, variant) {
    const [original, project] = ['original', 'project'].map((name) => path.join(temp, name))
    copyOriginal(task, original)
    copyOriginal(task, project)
    if (variant) cpSync(path.join(task.folder, 'hidden', variant), project, { recursive: true })
    return gradeTask(task.folder, { project, original, scratch: path.join(temp, 'scratch') })
  }

  for (const task of tasks) {
    const skip = task.screenshots && !findBrowser() && 'needs a browser'
    test(`${task.id}: the starting files fail`, { skip }, async () => assert.equal((await gradeWith(task)).score, 0))
    test(`${task.id}: the reference solution passes`, { skip }, async () => {
      const { score, checks } = await gradeWith(task, 'solution')
      assert.equal(score, 1, JSON.stringify(checks.filter(({ passed }) => !passed), null, 2))
    })
  }
  for (const task of tasks.filter(({ screenshots }) => !screenshots)) {
    test(`${task.id}: a tempting wrong answer fails`, async () => assert.equal((await gradeWith(task, 'wrong')).score, 0))
  }
  test('loans-page: removing content fails', { skip: !findBrowser() && 'needs a browser' }, async () => {
    const task = tasks.find(({ id }) => id === 'loans-page')
    const [original, project] = ['original', 'project'].map((name) => path.join(temp, name))
    copyOriginal(task, original)
    copyOriginal(task, project)
    cpSync(path.join(task.folder, 'hidden/solution'), project, { recursive: true })
    const page = path.join(project, 'index.html')
    writeFileSync(page, readFileSync(page, 'utf8').replace('3 days overdue', ''))
    assert.equal((await gradeTask(task.folder, { project, original, scratch: path.join(temp, 'scratch') })).score, 0)
  })
})
