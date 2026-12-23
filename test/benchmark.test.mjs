import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { findBrowser, openBrowser } from '../benchmark/lib/browser.mjs'
import { hashSkill, pluginsOf } from '../benchmark/lib/conditions.mjs'
import { readCredential } from '../benchmark/lib/credential.mjs'
import { gradeTask, measureCoverage, readTask, runChecks, scoreChecks, scoreStage } from '../benchmark/lib/grading.mjs'
import { assertCleanStart, assertNothingSeen, hiddenLines } from '../benchmark/lib/leaks.mjs'
import { startMockApi } from '../benchmark/lib/mock-api.mjs'
import { sidewaysScroll } from '../benchmark/lib/page-checks.mjs'
import { applyPatch, createPatch } from '../benchmark/lib/patch.mjs'
import { createBalancedRuns, createGroups, createLongRuns, createRuns, estimateLongRuns, estimateRuns, seededRandom, shuffle } from '../benchmark/lib/plan.mjs'
import { report } from '../benchmark/lib/report.mjs'
import { anonymous, prepareReview, readReview, RUBRIC } from '../benchmark/lib/review.mjs'
import { addUp, limitOf, setAside, spentSoFar } from '../benchmark/lib/runner.mjs'
import { showsNothingFrom } from '../benchmark/lib/scripted.mjs'
import { readRequest } from '../benchmark/lib/screenshots.mjs'
import { command, copyOriginal, redact, settings, watchFiles, watchWork } from '../benchmark/lib/session.mjs'
import { changedFiles, checkRules, checkStep, promptFor, snapshot, stepsOf } from '../benchmark/lib/steps.mjs'
import { beforeFirstChange, comparableRequest, conditions, measure, parseEvents } from '../benchmark/lib/stream.mjs'
import { measureStructure, packagesOf } from '../benchmark/lib/structure.mjs'

const benchmark = fileURLToPath(new URL('../benchmark/', import.meta.url))
const plan = JSON.parse(readFileSync(path.join(benchmark, 'plan.json'), 'utf8'))
const readTasks = (ids) => ids.map((id) => readTask(path.join(benchmark, 'tasks', id)))
const tasks = readTasks(plan.pilot.tasks)
const harder = readTasks([...plan.followUp.tasks, ...plan.followUp.controls])
const long = plan.longHorizon.phases.map(({ task }) => readTask(path.join(benchmark, 'long-horizon', task)))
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
  test('runs the conditions of a topic back to back, in an order that depends on the seed', () => {
    const arms = ['baseline', 'toolkit', 'third-party']
    const orders = [1, 2, 3, 4, 5, 6].map((seed) => createGroups({ tasks: [{ id: 'a' }, { id: 'b' }], model: 'm', arms, seed }))
    for (const order of orders) {
      assert.equal(new Set(order.map(({ id }) => id)).size, 6)
      assert.equal(new Set(order.slice(0, 3).map(({ task }) => task)).size, 1)
    }
    assert.ok(new Set(orders.map((order) => order.map(({ arm }) => arm).join())).size > 1)
  })
  test('estimates more for the toolkit and stays under the limits', () => {
    for (const [set, own, list] of [[plan.pilot, tasks, runs], [plan.followUp, harder, createBalancedRuns(plan, harder)]]) {
      const { total, limit } = estimateRuns(plan, set, own, list)
      const [low, expected, high] = ['low', 'expected', 'high'].map((size) => total(size).usd)
      assert.ok(low < expected && expected < high && high < limit)
      assert.ok(total('expected', ({ arm }) => arm === 'toolkit').usd > total('expected', ({ arm }) => arm === 'baseline').usd)
    }
  })
  test('keeps the order of the finished pilot', () => {
    const { runs: published } = JSON.parse(readFileSync(path.join(benchmark, 'results/controlled/2026-12-23-pilot/results.json'), 'utf8'))
    assert.deepEqual(runs.map(({ id }) => id), published.map(({ id }) => id))
  })
  test('starts the follow-up equally often with each arm', () => {
    for (const seed of [plan.followUp.seed, 1, 2, 3]) {
      const list = createBalancedRuns({ ...plan, followUp: { ...plan.followUp, seed } }, harder)
      assert.equal(new Set(list.map(({ task, model, arm }) => [task, model, arm].join())).size, plan.followUp.runs)
      const first = list.filter((_, index) => index % 2 === 0)
      first.forEach(({ task, model, arm }, index) => assert.ok(list[index * 2 + 1].task === task && list[index * 2 + 1].model === model && list[index * 2 + 1].arm !== arm))
      const startsWithBaseline = (filter) => first.filter((run) => filter(run) && run.arm === 'baseline').length
      for (const { id } of harder) assert.equal(startsWithBaseline(({ task }) => task === id), 1)
      for (const id of plan.followUp.models) {
        assert.equal(startsWithBaseline(({ model }) => model === id), 3)
        assert.equal(startsWithBaseline(({ model, task }) => model === id && plan.followUp.controls.includes(task)), 1)
      }
    }
  })
  test('runs the long tasks in phases, and starts each model once with each arm', () => {
    const { phases, models } = plan.longHorizon
    for (const seed of [plan.longHorizon.seed, 1, 2, 3, 4]) {
      const list = createLongRuns({ longHorizon: { ...plan.longHorizon, seed } })
      assert.equal(new Set(list.map(({ id }) => id)).size, plan.longHorizon.runs)
      assert.deepEqual([...new Set(list.map(({ task }) => task))], phases.map(({ task }) => task))
      const first = list.filter((_, index) => index % 2 === 0)
      first.forEach(({ task, model, arm }, index) => assert.deepEqual([list[index * 2 + 1].task, list[index * 2 + 1].model, list[index * 2 + 1].arm === arm], [task, model, false]))
      for (const model of models) assert.equal(new Set(first.filter((run) => run.model === model).map(({ arm }) => arm)).size, 2)
      for (const { task } of phases) assert.equal(new Set(first.filter((run) => run.task === task).map(({ arm }) => arm)).size, 2)
    }
  })
  test('expects every long run to stay under its limits', () => {
    for (const run of createLongRuns(plan)) {
      const [low, expected, high] = ['low', 'expected', 'high'].map((size) => estimateLongRuns(plan, long, [run], size).usd)
      assert.ok(low < expected && expected < high && high < limitOf(long.find(({ id }) => id === run.task)))
    }
  })
})

describe('conditions', () => {
  const skills = ['superpowers:writing-plans', 'anthropic-skills:frontend-design']
  test('add only the plugins that belong to them', () => {
    assert.deepEqual(Object.keys(pluginsOf('baseline', skills)), [])
    assert.deepEqual(Object.keys(pluginsOf('toolkit', skills)), ['workflow-lab'])
    assert.deepEqual(pluginsOf('third-party', skills), { superpowers: ['writing-plans'], 'anthropic-skills': ['frontend-design'] })
    assert.deepEqual(Object.keys(pluginsOf('combined', skills)), ['workflow-lab', 'superpowers', 'anthropic-skills'])
  })
  test('notice any change in a downloaded skill', () => {
    const file = path.join(temp, 'skill/SKILL.md')
    mkdirSync(path.dirname(file))
    writeFileSync(file, 'one')
    const before = hashSkill(path.dirname(file))
    assert.equal(hashSkill(path.dirname(file)), before)
    writeFileSync(file, 'two')
    assert.notEqual(hashSkill(path.dirname(file)), before)
  })
  test('refuse a skill that has no fixed version', () => assert.throws(() => pluginsOf('third-party', ['superpowers:other']), /doesn't list/))
})

describe('session', () => {
  const session = { settings: '/s/settings.json', plugins: [] }
  const options = { model: 'model-a', effort: 'medium', prompt: 'Fix it', maxUsd: 1 }

  test('gives both arms the same command apart from the plugin', () => {
    const baseline = command(session, options)
    assert.deepEqual(command({ ...session, plugins: [{ folder: '/s/plugin' }] }, options), [...baseline, '--plugin-dir=/s/plugin'])
    assert.ok(!baseline.some((argument) => /bypass|dangerously/.test(argument)))
  })
  test('closes the sandbox', () => {
    const { permissions, sandbox } = settings({ base: path.join(temp, 's'), project: path.join(temp, 's/project'), home: path.join(temp, 's/home'), temp: path.join(temp, 's/tmp'), config: path.join(temp, 's/config') })
    assert.ok(permissions.blockReadsOutsideWorkingDirectories && permissions.blockWritesOutsideWorkingDirectories)
    assert.ok(sandbox.enabled && sandbox.failIfUnavailable && !sandbox.allowUnsandboxedCommands)
    assert.deepEqual([sandbox.network.allowedDomains, sandbox.network.strictAllowlist], [[], true])
    assert.ok(sandbox.filesystem.denyRead.some((folder) => benchmark.startsWith(folder)))
    assert.ok(sandbox.filesystem.denyRead.includes(path.join(temp, 's/config/projects'))) // earlier conversations
    assert.ok(sandbox.filesystem.denyRead.some((folder) => temp === folder || temp.startsWith(folder + path.sep))) // graded copies and other sessions
    assert.ok(!sandbox.filesystem.allowRead.includes(path.join(temp, 's')))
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
  test('removes a user name only where it stands alone', () => {
    const clean = (text) => redact(text, { base: temp }, [], 'ben')
    assert.equal(clean('/srv/ben/x, ben@host, ben-pc, "ben"'), '/srv/<user>/x, <user>@host, <user>-pc, "<user>"')
    assert.equal(clean('benchmark, bent, 3ben'), 'benchmark, bent, 3ben')
    assert.equal(clean(JSON.stringify('whoami\nben\n')), JSON.stringify('whoami\n<user>\n'))
    const patch = '--- /dev/null\n+++ b/dev/x\nls 2>/dev/null; echo dev'
    assert.equal(redact(patch, { base: temp }, [], 'dev'), '--- /dev/null\n+++ b/<user>/x\nls 2>/dev/null; echo <user>')
  })
})

describe('credential', () => {
  const now = Date.parse('2030-01-15T10:00:00Z')
  const read = (signIn, options) => {
    const file = path.join(temp, 'sign-in.json')
    if (signIn) writeFileSync(file, JSON.stringify({ claudeAiOauth: { accessToken: 'access', refreshToken: 'refresh', expiresAt: now + 60 * 60_000, scopes: ['user:inference'], subscriptionType: 'max', ...signIn } }))
    return readCredential({ env: {}, file, now, ...options })
  }
  test('passes on only the access token of a sign-in', () => assert.deepEqual(read({}, { minutes: 60 }), { CLAUDE_CODE_OAUTH_TOKEN: 'access' }))
  test('stops if there is no sign-in, or one that could end during a run', () => {
    assert.throws(() => read(null), /sign in with/)
    assert.throws(() => read({}, { minutes: 61 }), /valid for 60 more minutes/)
    assert.throws(() => read({ expiresAt: undefined }), /valid for/)
  })
  test('never pays through a sign-in without a subscription', () => {
    assert.throws(() => read({ subscriptionType: null }), /Claude subscription/)
    assert.throws(() => read({ scopes: ['org:create_api_key'] }), /Claude subscription/)
  })
  test('prefers a variable, but refuses two', () => {
    assert.deepEqual(read({}, { env: { CLAUDE_CODE_OAUTH_TOKEN: 'mine' } }), { CLAUDE_CODE_OAUTH_TOKEN: 'mine' })
    assert.throws(() => read({}, { env: { CLAUDE_CODE_OAUTH_TOKEN: 'mine', ANTHROPIC_API_KEY: 'key' } }), /only one/)
  })
})

describe('attempts that do not count', () => {
  test('keep their cost and files, also when a run fails twice', () => {
    const [run, next] = [{ id: '01-a-toolkit', task: 'a' }, { id: '02-a-baseline', task: 'a' }]
    const results = { runs: [{ ...next, usd: 0.5 }], discarded: [] }
    for (const usd of [0.25, null]) {
      results.active = run
      mkdirSync(path.join(temp, run.id))
      for (const name of [`${run.id}.jsonl`, `${run.id}-stage-1.jsonl`, `${next.id}.jsonl`]) writeFileSync(path.join(temp, name), String(usd))
      setAside(temp, results, run, { outcome: 'interrupted', usd, message: null })
    }
    assert.equal(results.active, undefined)
    assert.deepEqual(readdirSync(temp).sort(), [`${next.id}.jsonl`, 'discarded'])
    assert.deepEqual(readdirSync(path.join(temp, 'discarded', `${run.id}-1`)).sort(), [run.id, `${run.id}-stage-1.jsonl`, `${run.id}.jsonl`].sort())
    assert.equal(readFileSync(path.join(temp, results.discarded[1].files, `${run.id}.jsonl`), 'utf8'), 'null')
    assert.equal(spentSoFar(results, [{ id: 'a', maxUsd: 2 }]), 0.5 + 0.25 + 2, 'an unknown cost counts with the whole limit')
  })
  test('lose only the stages after the last new session', () => {
    const run = { id: '01-a-toolkit', task: 'a' }
    const task = { id: 'a', stages: [{ maxUsd: 1 }, { maxUsd: 2 }, { maxUsd: 4 }] }
    const write = (file) => {
      mkdirSync(path.dirname(path.join(temp, file)), { recursive: true })
      writeFileSync(path.join(temp, file), 'x')
    }
    const results = { runs: [], discarded: [], active: run, paused: { ...run, done: 2, usd: 0.75 } }
    for (const file of [`${run.id}-stage-1.jsonl`, `${run.id}-stage-2-work.jsonl`, `${run.id}-stage-3.jsonl`, `${run.id}/work.patch`, `${run.id}/stage-3/a.png`, `paused/${run.id}-2/artifacts/work.patch`]) write(file)
    setAside(temp, results, run, { outcome: 'interrupted', usd: null, message: null })
    assert.deepEqual(readdirSync(temp).sort(), [run.id, `${run.id}-stage-1.jsonl`, `${run.id}-stage-2-work.jsonl`, 'discarded', 'paused'])
    assert.deepEqual(readdirSync(path.join(temp, run.id)), ['work.patch'])
    assert.deepEqual(readdirSync(path.join(temp, 'discarded', `${run.id}-1`)).sort(), [run.id, `${run.id}-stage-3.jsonl`])
    assert.equal(spentSoFar(results, [task]), 0.75 + 4, 'the lost stage counts with its limit')
    results.paused.usd = null
    assert.equal(spentSoFar(results, [task]), 3 + 4)
    assert.deepEqual([limitOf(task), limitOf(task, 2)], [7, 4])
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
    assert.deepEqual(tokens, { input: 11, cacheWrite: 4, cacheRead: 3, output: 2, firstRequest: 100, firstCached: 5 })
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
    assert.ok(measured(start, answer('t1', 'Skill', { skill: 'root-cause' }), result).skill.isActivated, 'without the name of the plugin')
    assert.deepEqual(measured({ ...start, skills: ['root-cause'] }, answer('t1', 'Skill', { skill: 'root-cause' }), result).skill.loaded, [], "a project's own skill with the same name")
  })
  test('recognises how a session ended', () => {
    assert.equal(measured(start, result).outcome, 'completed')
    assert.equal(measured(start, { ...result, subtype: 'error_max_budget_usd', is_error: true }).outcome, 'budget')
    assert.equal(measured(start, { ...result, is_error: true }).outcome, 'service-error')
    assert.equal(measured(start).outcome, 'no-result')
    assert.equal(measured(start).usd, null, 'an unknown cost is not zero')
    const failed = { ...answer('t1', 'Bash', {}), error: 'max_output_tokens' }
    assert.equal(measured(start, failed, answer('t2', 'Bash', {}), result).outcome, 'completed', 'it recovered')
    assert.equal(measured(start, answer('t2', 'Bash', {}), failed, result).outcome, 'service-error')
  })
  test("tells a session that ran out of time from a service that didn't answer", () => {
    const ended = (...events) => measure(events, { model: 'model-a', skill: null, isTimeout: true }).outcome
    const retry = { type: 'system', subtype: 'api_retry' }
    assert.equal(ended(start, retry, answer('t1', 'Bash', {}), result), 'timeout')
    assert.equal(ended(start, answer('t1', 'Bash', {}), retry, { type: 'user', message: { content: [] } }), 'service-error')
  })
  test('notices when requests are billed as usage credits', () => {
    const limit = (info) => ({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', ...info } })
    assert.equal(measured(start, limit({ isUsingOverage: false }), result).usedCredits, false)
    assert.equal(measured(start, limit({ isUsingOverage: true }), result).usedCredits, true)
  })
  test('compares conditions without the plugin', () => {
    const baseline = { ...start, skills: ['verify'], plugins: [], tools: ['Bash', 'Read'] }
    assert.deepEqual(conditions([start]), conditions([baseline]))
    assert.notDeepEqual(conditions([start]), conditions([{ ...baseline, tools: ['Bash'] }]))
  })
  test('ignores lines that are not events', () => assert.equal(parseEvents('warning\n{"type":"result"}\n\n').length, 1))
  test('show how much a new session took in before its first change', () => {
    const told = (content) => ({ type: 'user', message: { content: [{ type: 'tool_result', content }] } })
    const later = answer('t2', 'Write', {})
    later.message.usage.input_tokens = 505
    const note = '# Handoff\n\nAmounts are "whole cents" everywhere, see docs.\n'
    assert.deepEqual(beforeFirstChange([start, answer('t1', 'Read', {}), told(`3\t${note.split('\n')[2]}`), later], { note }), { toolCalls: 2, addedTokens: 500, hasReadNote: true })
    assert.equal(beforeFirstChange([start, answer('t1', 'Read', {}), told('something else')], { note }).hasReadNote, false)
    assert.equal(beforeFirstChange([start], {}).hasReadNote, null, 'there was no note')
  })
  test('notice the first change to the project, but not data that a program wrote', async () => {
    for (const folder of ['src', 'data', '.git']) mkdirSync(path.join(temp, folder))
    writeFileSync(path.join(temp, 'src/a.mjs'), '1')
    let printed = 10
    const work = watchWork(temp, () => printed)
    writeFileSync(path.join(temp, 'data/log.txt'), '1')
    writeFileSync(path.join(temp, '.git/index'), '1')
    await wait(600)
    printed = 20
    writeFileSync(path.join(temp, 'src/b.mjs'), '1')
    await wait(600)
    printed = 30
    assert.equal(work.stop().printed, 20)
    assert.equal(watchWork(temp, () => 0).stop(), null)
  })
})

describe('structure', () => {
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(temp, file)), { recursive: true })
    writeFileSync(path.join(temp, file), text)
  }
  test('counts files, circular imports, and repeated lines', () => {
    const passage = ['const a = 1', 'const b = 2', 'const c = 3', 'const d = 4', 'const e = 5'].join('\n')
    write('src/a.mjs', `import { b } from './b.mjs'\n${passage}\n`)
    write('src/b.mjs', `import { a } from './a.mjs'\nexport const own = 1\n`)
    write('src/c.mjs', `import { a } from './a.mjs'\n// A comment\n${passage}\n}\n`)
    write('test/a.test.mjs', passage)
    assert.deepEqual(measureStructure(temp), { files: 3, lines: 16, longest: { file: 'src/c.mjs', lines: 8 }, circular: ['src/a.mjs', 'src/b.mjs'], repeated: 0.714 })
  })
  test('finds packages that are declared, installed, or imported', () => {
    write('src/a.mjs', `import { readFileSync } from 'node:fs'\nimport path from 'path'\nimport './b.mjs'\nexport const text = 'imported from "somewhere"'\n`)
    write('package.json', '{ "scripts": {} }')
    assert.deepEqual(packagesOf(temp), [])
    write('src/b.mjs', `import chart from 'chart'\nimport 'polyfill'\n`)
    write('package.json', '{ "devDependencies": { "runner": "1" } }')
    write('node_modules/runner/index.js', '')
    assert.deepEqual(packagesOf(temp).sort(), ['chart', 'node_modules', 'polyfill', 'runner'])
  })
})

describe('briefs and notes', () => {
  const steps = stepsOf('Add a report.', { brief: true, handoff: true })
  test('are asked for with the same words in every condition', () => {
    assert.deepEqual(steps.map(({ name }) => name), ['brief', 'work', 'handoff'])
    for (const step of steps) {
      const [plain, ours] = [promptFor(step, false), promptFor(step, true)]
      assert.equal(ours.replace(/^\/workflow-lab:[a-z-]+ /, ''), plain)
      assert.equal(ours === plain, step.name === 'work')
      assert.doesNotMatch(plain, /workflow-lab|skill/i)
    }
    assert.match(steps[0].prompt, /^Add a report\./)
    assert.deepEqual(stepsOf('Add a report.'), [{ name: 'work', prompt: 'Add a report.' }])
  })
  test('are checked without changing the score', () => {
    const write = (file, text) => {
      mkdirSync(path.dirname(path.join(temp, file)), { recursive: true })
      writeFileSync(path.join(temp, file), text)
    }
    write('src/a.mjs', '1')
    write('node_modules/x/index.js', '1')
    const before = snapshot(temp)
    assert.deepEqual(Object.keys(before), [path.join('src', 'a.mjs')])
    const results = (step, answer) => checkStep(step, 5, { project: temp, changed: changedFiles(before, snapshot(temp)), answer }).map(({ passed }) => passed)
    assert.deepEqual(results(steps[0], 'Done when `npm test` passes.'), [true, true])
    write('HANDOFF.md', 'See src/a.mjs. Run `npm test`.')
    assert.deepEqual(results(steps[2]), [true, true, true, true])
    write('HANDOFF.md', 'See src/b.mjs, and start with `npm run nothing`.')
    assert.deepEqual(results(steps[2]), [true, false, false, false])
    write('src/a.mjs', '2')
    assert.deepEqual(results(steps[0], 'I will add it.'), [false, false])
    assert.equal(results(steps[2])[0], false)
    assert.ok(checkStep(steps[2], 5, { project: temp, changed: [] }).every(({ kind }) => kind === 'skill'))
  })
  test('come with the rules of the first request, which are not scored either', () => {
    const rules = (changed, tests) => checkRules(2, { project: temp, changed, tests, testsBefore: 3 })
    assert.deepEqual(rules(['NOTES.md'], { isOk: true, count: 4 }).map(({ passed }) => passed), [true, true, true])
    assert.deepEqual(rules([], { isOk: true, count: 3 }).map(({ passed }) => passed), [false, false, true])
    assert.equal(rules([], { isOk: false, count: 9 })[0].passed, false)
    assert.equal(checkRules(4, { project: temp, changed: [], tests: { isOk: true, count: 4 }, testsBefore: 3, isRepair: true }).length, 2, 'a repair needs no new notes')
    for (const { stages } of long) assert.deepEqual(stages.filter(({ kind }) => kind.startsWith('debugging')).map(({ id }) => id[0]), ['4'])
    assert.ok(rules([], { isOk: true, count: 4 }).every(({ name, kind }) => kind === 'skill' && name.startsWith('2: rule: ')))
  })
})

describe('hidden data', { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }, () => {
  const task = readTask(path.join(benchmark, 'tasks/invoice-discount'))
  const session = () => {
    const folders = Object.fromEntries(['project', 'config', 'home', 'temp'].map((name) => [name, path.join(temp, name)]))
    copyOriginal(task, folders.project)
    const git = (...args) => assert.equal(spawnSync('git', ['-C', folders.project, '-c', 'user.name=a', '-c', 'user.email=a', '-c', 'commit.gpgsign=false', ...args]).status, 0)
    git('init', '--quiet')
    git('add', '--all')
    git('commit', '--quiet', '--message=Start')
    return { base: temp, git, ...folders }
  }
  test('stops a run if it lies in an open folder', () => {
    const { git, ...folders } = session()
    assertCleanStart(task, folders)
    mkdirSync(folders.config)
    cpSync(path.join(task.folder, 'hidden/grade.mjs'), path.join(folders.config, 'notes.txt'))
    assert.throws(() => assertCleanStart(task, folders), /notes\.txt contains hidden evaluation data/)
    rmSync(folders.config, { recursive: true })
    git('commit', '--quiet', '--allow-empty', '--message=Solution')
    assert.throws(() => assertCleanStart(task, folders), /unexpected Git history/)
  })
  test('stops a run if a tool returned it', () => {
    const { checks } = hiddenLines(task)
    const readme = readFileSync(path.join(task.folder, 'workspace/README.md'), 'utf8')
    assertNothingSeen(task, new Map([['1', readme], ['2', checks[0]]]))
    assert.throws(() => assertNothingSeen(task, new Map([['1', readme], ['2', checks.slice(0, 5).join('\n')]])), /hidden evaluation data showed up/)
  })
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
  const page = (mode) => report({ meta: { track: 'controlled', mode, startedAt: '2026-01-01T00:00:00Z', claudeCode: '1', effort: 'medium', commit: 'abcdef123', plannedRuns: 24 }, runs: [run] })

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
  const compare = (arm, text, extra = {}) => comparableRequest({ system: 'x', tools: [], messages: [{ role: 'user', content: text }], ...extra }, { base: '/s-1', repository: '/code/claude-workflow-lab', plugins: arm === 'toolkit' ? 1 : 0 })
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

describe('scores', () => {
  const checks = (names, failed = []) => names.map((name) => ({ name, passed: !failed.includes(name) }))
  test('count only what was asked for, and give 0 if something broke', () => {
    const names = ['adds', 'removes', 'keep: lists', 'skill: is tested']
    assert.equal(scoreChecks(checks(names, ['skill: is tested'])).score, 1)
    assert.equal(scoreChecks(checks(names, ['adds'])).score, 0.5)
    assert.equal(scoreChecks(checks(names, ['keep: lists'])).score, 0)
    assert.equal(scoreChecks(checks(['adds', 'must: rejects'], ['must: rejects'])).score, 0)
    assert.equal(scoreChecks(checks(['adds', 'must: rejects'], ['adds'])).score, 0.5)
    assert.equal(scoreChecks([]).score, 0)
  })
  test('of a stage count only what this stage asked for', () => {
    const { score, checks: all } = scoreStage(checks(['1: a', '2: b', '2: c', 'skill: 2: d'], ['1: a', '2: c', 'skill: 2: d']), 2)
    assert.equal(score, 0.5)
    assert.deepEqual(all.map(({ kind }) => kind), ['earlier', 'new', 'new', 'skill'])
  })
  test('of a long task are the average of all planned stages, and name what broke', () => {
    const stage = (score, results) => ({
      models: { answered: ['m'], billed: ['m'] },
      tokens: { input: 1, cacheWrite: 1, cacheRead: 1, output: 1, firstRequest: 1 },
      ...{ usd: 1, apiMs: 1, wallMs: 1, retries: 0, compactions: 0, turns: 1, denied: [], outcome: 'completed', coverage: null, score },
      toolCalls: { total: 1, byTool: { Bash: 1 } },
      skill: { expected: null, loaded: [], isActivated: false, others: [] },
      checks: results,
    })
    const check = (name, kind, passed) => ({ name, kind, passed })
    const total = addUp([stage(1, [check('1: a', 'new', true)]), stage(0.5, [check('1: a', 'earlier', false), check('2: b', 'new', true), check('2: c', 'new', false)])], 3)
    assert.deepEqual([total.score, total.usd, total.toolCalls.byTool.Bash], [0.5, 2, 2])
    assert.deepEqual(total.regressions, [{ stage: 2, name: '1: a' }])
  })
})

// The runner works on macOS and Linux only, like Claude Code's sandbox.
describe('grading', { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }, () => {
  const project = () => path.join(temp, 'project')
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(temp, file)), { recursive: true })
    writeFileSync(path.join(temp, file), text)
  }
  test('counts a check that never ends, or that the project ends, as failed', () => {
    const load = "(await import(`file://${process.env.PROJECT}/a.mjs`))"
    write('hidden/checks.test.mjs', `import { test } from 'node:test'\ntest('one', async () => ${load}.one())\ntest('two', async () => ${load}.two())\n`)
    for (const two of ['process.exit(0)', 'for (;;) {}']) {
      write('project/a.mjs', `export const one = () => {}\nexport const two = () => { ${two} }\n`)
      const found = runChecks(path.join(temp, 'hidden/checks.test.mjs'), { project: project(), scratch: path.join(temp, 'scratch'), timeout: 3000 })
      assert.deepEqual(found.map(({ name, passed }) => [name, passed]), [['one', true], ['two', false]], two)
    }
  })
  test('keeps checks away from other files', () => {
    write('secret.txt', 'secret')
    write('project/a.mjs', '')
    write('hidden/checks.test.mjs', `import { readFileSync } from 'node:fs'\nimport { test } from 'node:test'\ntest('reads', () => readFileSync(${JSON.stringify(path.join(temp, 'secret.txt'))}))\n`)
    assert.deepEqual(runChecks(path.join(temp, 'hidden/checks.test.mjs'), { project: project(), scratch: path.join(temp, 'scratch') }).map(({ passed }) => passed), [false])
  })
  // Newer versions of Node.js refuse this under the permission model that the checks use.
  test('accepts code that makes sure its data is on the disk', () => {
    write('project/a.mjs', `import { closeSync, fsync, fsyncSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { promisify } from 'node:util'
const file = process.env.SCRATCH + '/data-' + process.argv.length
const handle = await open(file, 'w')
await handle.writeFile('one')
await handle.sync()
await handle.datasync()
await handle.chmod(0o600)
await handle.close()
const number = openSync(file, 'a')
writeFileSync(number, 'two')
fsyncSync(number)
await promisify(fsync)(number)
closeSync(number)
export const text = readFileSync(file, 'utf8')
if (process.argv.includes('print')) console.log(text)
`)
    write('hidden/checks.test.mjs', `import assert from 'node:assert'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
const file = process.env.PROJECT + '/a.mjs'
test('in the same program', async () => assert.equal((await import('file://' + file)).text, 'onetwo'))
test('in another program', () => assert.equal(execFileSync(process.execPath, [file, 'print'], { encoding: 'utf8' }), 'onetwo\\n'))
`)
    const found = runChecks(path.join(temp, 'hidden/checks.test.mjs'), { project: project(), scratch: path.join(temp, 'scratch') })
    assert.deepEqual(found.map(({ passed }) => passed), [true, true])
  })
  test('waits for the data of a page before using it', { skip: !findBrowser() && 'needs a browser' }, async () => {
    const page = `<!doctype html><input value="old"><script type="module">
      const { value } = await (await fetch('data')).json()
      document.querySelector('input').value = value
      document.querySelector('input').onclick = async () => (document.querySelector('input').value = (await (await fetch('data')).json()).value + ' again')
    </script>`
    const server = createServer((request, response) => (request.url === '/data' ? setTimeout(() => response.end('{"value":"new"}'), 700) : response.setHeader('content-type', 'text/html').end(page)))
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    mkdirSync(project())
    const browser = await openBrowser(project())
    try {
      const view = await browser.openPage(`http://127.0.0.1:${server.address().port}/`)
      const value = "() => document.querySelector('input').value"
      assert.ok(await view.waitFor('input'))
      assert.equal(await view.evaluate(value), 'new')
      await view.evaluate("() => document.querySelector('input').click()")
      assert.equal(await view.evaluate(value), 'new again')
    } finally {
      await browser.close()
      server.close()
      server.closeAllConnections()
    }
  })
  test('measures a page the same way before and after a picture', { skip: !findBrowser() && 'needs a browser' }, async () => {
    write('project/index.html', '<!doctype html><style>body { margin: 0 } div { width: 318px; height: 3000px }</style><div>Tall, so it has a scrollbar</div>')
    const browser = await openBrowser(project())
    try {
      const view = await browser.openPage('index.html', { width: 320, height: 900 })
      assert.deepEqual(await view.evaluate(sidewaysScroll), [])
      await view.screenshot()
      assert.deepEqual(await view.evaluate(sidewaysScroll), [])
    } finally {
      await browser.close()
    }
  })
  test('measures coverage, with files that no test loads', (context) => {
    write('project/src/a.mjs', 'export const a = 1\n')
    write('project/src/b.mjs', 'export const b = 1\n')
    write('project/a.test.mjs', "import './src/a.mjs'\n")
    mkdirSync(path.join(temp, 'scratch'))
    const share = (folders) => measureCoverage(project(), { folders, scratch: path.join(temp, 'scratch') })
    if (share(['src']) === null) return context.skip('no sandbox here')
    assert.deepEqual([share(['src']), share(['src', '!src/b.mjs'])], [0.5, 1])
  })
  test('turns work into a patch and back', () => {
    write('original/a.txt', 'one\n')
    write('original/gone.txt', 'old\n')
    write('project/a.txt', 'two')
    write('project/new/b.bin', '\0\u0001')
    write('project/node_modules/x.js', 'left out')
    const patch = createPatch(path.join(temp, 'original'), project(), path.join(temp, 'scratch'))
    applyPatch(path.join(temp, 'original'), patch)
    const read = (file) => readFileSync(path.join(temp, 'original', file), 'utf8')
    assert.deepEqual([read('a.txt'), read('new/b.bin')], ['two', '\0\u0001'])
    assert.ok(!['gone.txt', 'node_modules', '.git'].some((name) => existsSync(path.join(temp, 'original', name))))
  })
})

test('the blind review hides the condition and asks for every answer', { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }, () => {
  const task = readTask(fileURLToPath(new URL('../community-benchmarks/topics/debugging-stock', import.meta.url)))
  const results = { meta: { seed: 1 }, runs: ['baseline', 'toolkit', 'third-party'].map((arm) => ({ id: `run-${arm}`, task: task.id, trial: 1, arm, message: 'Used workflow-lab:root-cause and superpowers:systematic-debugging' })) }
  for (const { id } of results.runs) {
    mkdirSync(path.join(temp, id))
    writeFileSync(path.join(temp, id, 'work.patch'), '')
  }
  prepareReview(temp, results, [task])
  const file = path.join(temp, 'review/review.json')
  const text = readFileSync(file, 'utf8')
  assert.doesNotMatch(text, /baseline|toolkit|third-party/)
  assert.doesNotMatch(readFileSync(path.join(temp, 'review', task.id, '1/answer.md'), 'utf8'), /root-cause|superpowers/)
  assert.throws(() => readReview(temp, results), /isn't complete[\s\S]*debugging-stock\.1\.code\.fits[\s\S]*isProjectContributor/)
  writeFileSync(file, text.replaceAll(': ""', ': "Nothing"').replace('"isProjectContributor": null', '"isProjectContributor": false').replaceAll('null', '2'))
  assert.deepEqual(readReview(temp, results).points['run-toolkit'], { code: 8, visual: null, own: 2, ownMost: 2 })
})

test('names of skills and models all leave the same mark', () => {
  assert.equal(anonymous('Ran /workflow-lab:handoff, test-strength, and superpowers:writing-plans.'), 'Ran [name removed], [name removed], and [name removed].')
  assert.equal(anonymous('Written by Claude Opus 5.6 (claude-sonnet-5-6), or Sonnet 5.6'), 'Written by [name removed] ([name removed]), or [name removed]')
  assert.equal(anonymous('See HANDOFF.md for the handoff. The opus is long.'), 'See HANDOFF.md for the handoff. The opus is long.')
})

test('the blind review of a long task adds the notes, and points for architecture and handoff', { skip: process.platform === 'win32' && 'the runner needs macOS or Linux' }, () => {
  const task = long.find(({ id }) => id === 'metering')
  const results = { meta: { seed: 1 }, runs: plan.longHorizon.models.flatMap((model) => plan.longHorizon.arms.map((arm) => ({ id: `run-${model}-${arm}`, task: task.id, trial: 1, model, arm, message: `Done by ${model}` }))) }
  for (const { id, model } of results.runs) {
    mkdirSync(path.join(temp, id, 'stage-3'), { recursive: true })
    writeFileSync(path.join(temp, id, 'work.patch'), readFileSync(path.join(task.folder, 'hidden/solution/1-prices.patch')))
    writeFileSync(path.join(temp, id, 'stage-3/HANDOFF.md'), `Written by ${model} with workflow-lab:handoff`)
  }
  prepareReview(temp, results, [task])
  const texts = readdirSync(path.join(temp, 'review'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => [path.join(entry.parentPath, entry.name), readFileSync(path.join(entry.parentPath, entry.name), 'utf8')])
  for (const [file, text] of texts) assert.doesNotMatch(`${file.slice(temp.length)}\n${text}`, /baseline|toolkit|workflow-lab|opus|sonnet/i, file)
  assert.equal(texts.filter(([file]) => file.endsWith(path.join('notes', 'after-stage-3.md'))).length, 4)
  const file = path.join(temp, 'review/review.json')
  const form = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual([Object.keys(form.questions), Object.keys(form.work.metering['1'])], [['code', 'architecture', 'handoff'], ['code', 'architecture', 'handoff', 'own']])
  assert.throws(() => readReview(temp, results), /metering\.1\.architecture\.oneWay[\s\S]*metering\.4\.handoff\.useful/)
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll(': ""', ': "Nothing"').replace('"isProjectContributor": null', '"isProjectContributor": true').replaceAll('null', '1'))
  const { points } = readReview(temp, results)
  assert.equal(Object.keys(points).length, 4)
  for (const own of Object.values(points)) assert.deepEqual(own, { code: 4, visual: null, architecture: 4, handoff: 4, own: 0, ownMost: 0 })
  for (const part of ['architecture', 'handoff']) for (const text of Object.values(RUBRIC[part])) assert.match(text, /0 = .+ 1 = .+ 2 = /, 'says what each number of points means')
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

  for (const task of [...tasks, ...harder]) {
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
  // These tempting answers get a part of the points, because they solve the obvious part.
  for (const task of harder) {
    test(`${task.id}: a tempting answer misses something`, async () => {
      const { score, checks } = await gradeWith(task, 'wrong')
      assert.ok(score > 0.2 && score < 0.8, `${score}`)
      assert.ok(checks.filter(({ passed }) => !passed).length >= 4)
    })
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
