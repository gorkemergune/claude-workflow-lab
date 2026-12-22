// Runs the pilot: every task with every model, with and without the plugin.
//
//   node benchmark/run.mjs                              shows the plan. Runs nothing
//   node benchmark/run.mjs --commands                   also shows every command
//   node benchmark/run.mjs --mock [--task <name>]       full rehearsal without a model
//   node benchmark/run.mjs --paid --max-total-usd <n>   the real pilot. Costs money
//   node benchmark/run.mjs --paid --max-total-usd <n> --resume <folder>

import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { findBrowser } from './lib/browser.mjs'
import { gradeTask, readTask } from './lib/grading.mjs'
import { startMockApi } from './lib/mock-api.mjs'
import { createRuns, estimatePilot } from './lib/plan.mjs'
import { modelName, report } from './lib/report.mjs'
import { startScreenshots } from './lib/screenshots.mjs'
import { isolationProbes, solutionSteps, toolAnswers } from './lib/scripted.mjs'
import { command, copyOriginal, CREDENTIALS, hashFolder, leftovers, prepareSession, redact, removeSession, repository, runSession } from './lib/session.mjs'
import { comparableRequest, conditions, hash, measure, parseEvents } from './lib/stream.mjs'

const MOCK_CREDENTIAL = 'mock-credential-0000'
const FINAL = ['completed', 'budget', 'timeout'] // Other outcomes are repeated, not scored.

const { values: options } = parseArgs({
  options: {
    mock: { type: 'boolean' },
    paid: { type: 'boolean' },
    commands: { type: 'boolean' },
    task: { type: 'string' },
    'max-total-usd': { type: 'string' },
    resume: { type: 'string' },
  },
})
const plan = JSON.parse(readFileSync(path.join(repository, 'benchmark/plan.json'), 'utf8'))
const tasks = plan.pilot.tasks.map((id) => readTask(path.join(repository, 'benchmark/tasks', id)))
const runs = createRuns(plan, tasks)
const taskOf = (run) => tasks.find((task) => task.id === run.task)

const print = (text = '') => console.log(text)
const mark = (isPass) => (isPass ? '[✓]' : '[×]')
const title = (text) => print(`\n${text}`)
const row = (cells, widths) => print(`  ${cells.map((cell, i) => (widths[i] < 0 ? String(cell).padStart(-widths[i]) : String(cell).padEnd(widths[i]))).join('  ')}`.trimEnd())

try {
  if (options.mock && options.paid) throw new Error('choose either --mock or --paid')
  if (options.task && !options.mock) throw new Error('--task works only with --mock')
  if (options.mock) await execute('mock')
  else if (options.paid) await execute('paid')
  else showPlan()
} catch (error) {
  console.error(`\n[×] ${error.message}`)
  process.exitCode = 1
}

function showPlan() {
  const { total, limit } = estimatePilot(plan, tasks, runs)
  print(`[ ] Claude Workflow Lab: pilot plan. Nothing has been run.`)

  title(`${runs.length} runs: ${plan.models.length} models x ${plan.arms.length} conditions x ${tasks.length} tasks, effort ${plan.effort}`)
  for (const task of tasks) row([task.id, task.skill, `up to ${task.timeoutMinutes} min and $${task.maxUsd.toFixed(2)} each`], [18, 15, 0])

  title(`Order (seed ${plan.pilot.seed})`)
  runs.forEach((run, index) => row([index + 1, run.task, modelName(run.model), run.arm], [-2, 18, 12, 0]))

  title('Estimate. These are assumptions from plan.json, not measurements')
  row(['', 'Low', 'Expected', 'High'], [22, -10, -10, -10])
  const sizes = ['low', 'expected', 'high'].map((size) => total(size))
  const millions = (value) => `${(value / 1e6).toFixed(2)} M`
  row(['Read from the cache', ...sizes.map(({ read }) => millions(read))], [22, -10, -10, -10])
  row(['Written to the cache', ...sizes.map(({ written }) => millions(written))], [22, -10, -10, -10])
  row(['Output', ...sizes.map(({ generated }) => millions(generated))], [22, -10, -10, -10])
  row(['Cost', ...sizes.map(({ usd }) => `$${usd.toFixed(2)}`)], [22, -10, -10, -10])
  for (const model of plan.models) row([`  ${modelName(model.id)}`, ...['low', 'expected', 'high'].map((size) => `$${total(size, (run) => run.model === model.id).usd.toFixed(2)}`)], [22, -10, -10, -10])
  print(`  The limits for single runs add up to $${limit.toFixed(2)}. --max-total-usd stops the pilot earlier.`)

  if (options.commands) {
    title('Commands. Each runs in a new folder, with only the variables listed in lib/session.mjs')
    for (const run of runs) {
      const task = taskOf(run)
      const session = { settings: '<session>/settings.json', plugin: run.arm === 'toolkit' && '<session>/config/plugins/workflow-lab' }
      const quote = (text) => (/^[\w./=,<>-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`)
      print(`\n# ${run.id}\nclaude ${command(session, { model: run.model, effort: plan.effort, prompt: task.prompt, maxUsd: task.maxUsd }).map(quote).join(' ')}`)
    }
  }
  title('Next')
  print('  node benchmark/run.mjs --mock                       rehearse without a model')
  print(`  node benchmark/run.mjs --paid --max-total-usd <n>   start the pilot. ${plan.pilot.approvedToRun ? 'Approved' : 'Not approved yet, so it refuses to start'}`)
}

async function execute(mode) {
  const isMock = mode === 'mock'
  const { program, version } = checkComputer()
  const maxTotal = isMock ? Infinity : checkPermission()
  const credential = isMock ? { ANTHROPIC_API_KEY: MOCK_CREDENTIAL } : readCredential()
  const selected = runs.filter((run) => !options.task || run.task === options.task)
  if (!selected.length) throw new Error(`there is no task called ${options.task}`)

  print(`[ ] Claude Workflow Lab: ${isMock ? 'simulated run. No model is called' : 'paid pilot'}`)
  print(`    Claude Code ${version}`)
  await checkIsolation(program)

  const { folder, results } = openResults(mode, version, selected.length)
  const save = () => {
    writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
    writeFileSync(path.join(folder, 'report.html'), report(results))
  }

  title('Runs')
  for (const [index, run] of selected.entries()) {
    if (results.runs.some(({ id }) => id === run.id)) continue
    const task = taskOf(run)
    const spent = [...results.runs, ...results.discarded].reduce((sum, { usd }) => sum + (usd ?? 0), 0)
    if (spent + task.maxUsd > maxTotal) {
      throw new Error(`stopped before run ${index + 1}: $${spent.toFixed(2)} is used, and the next run could pass the $${maxTotal} limit. Continue with a higher limit and --resume ${path.relative(process.cwd(), folder)}`)
    }

    const result = await executeRun(run, task, { program, credential, isMock, folder })
    if (!FINAL.includes(result.outcome)) {
      results.discarded.push({ id: run.id, outcome: result.outcome, usd: result.usd, message: result.message })
      save()
      throw new Error(`run ${index + 1} ended with "${result.outcome}": ${result.message ?? 'no message'}. It isn't counted. Continue later with --resume ${path.relative(process.cwd(), folder)}`)
    }
    results.runs.push(result)
    save()
    row(
      [`${index + 1}/${selected.length}`, run.task, modelName(run.model), run.arm, `score ${result.score.toFixed(2)}`, `${(result.wallMs / 1000).toFixed(0)} s`, isMock ? '' : `$${result.usd.toFixed(2)}`, run.arm === 'toolkit' ? `skill ${result.skill.isActivated ? 'loaded' : 'not loaded'}` : ''],
      [-5, 18, 12, 8, 10, -5, isMock ? 0 : -6, 0],
    )
    checkPair(results.runs, run)
  }
  save()
  title('Finished')
  print(`  ${path.relative(process.cwd(), path.join(folder, 'report.html'))}`)
}

async function executeRun(run, task, { program, credential, isMock, folder }) {
  const session = prepareSession(task, run.arm)
  const secrets = Object.values(credential)
  let api, screenshots
  try {
    if (isMock) api = await startMockApi(solutionSteps(task, session, run.arm))
    if (task.screenshots) screenshots = await startScreenshots(session.project)
    const startHash = hashFolder(session.project)
    const ended = await runSession(program, session, {
      model: run.model,
      effort: plan.effort,
      prompt: task.prompt,
      maxUsd: task.maxUsd,
      timeoutMs: task.timeoutMinutes * 60_000,
      protectedFiles: task.protected,
      credential: isMock ? { ...credential, ANTHROPIC_BASE_URL: api.url } : credential,
    })
    await screenshots?.stop()

    const events = parseEvents(ended.stdout)
    const measured = measure(events, { model: run.model, skill: task.skill })
    const outcome = ended.isTimeout ? 'timeout' : measured.outcome
    writeFileSync(path.join(folder, `${run.id}.jsonl`), redact(ended.stdout, session, secrets))

    // The hidden checks run on a copy, after the session and its programs have ended.
    const [project, original] = ['graded', 'original'].map((name) => path.join(session.base, name))
    cpSync(session.project, project, { recursive: true, filter: (file) => !['.git', '.screenshots'].includes(path.basename(file)) })
    copyOriginal(task, original)
    const artifacts = path.join(folder, run.id)
    const graded = await gradeTask(task.folder, { project, original, scratch: path.join(session.base, 'scratch'), artifacts })
    const isSame = (file) => existsSync(path.join(project, file)) && readFileSync(path.join(project, file)).equals(readFileSync(path.join(original, file)))

    const result = {
      ...run,
      title: task.title,
      ...measured,
      outcome,
      score: outcome === 'completed' ? graded.score : 0,
      checks: graded.checks,
      wallMs: ended.wallMs,
      screenshots: screenshots?.count() ?? null,
      protectedFiles: { changed: ended.changedDuringRun, differentAtEnd: task.protected.filter((file) => !isSame(file)) },
      conditions: { ...conditions(events), effort: plan.effort, startHash, promptHash: hash(task.prompt), maxUsd: task.maxUsd, timeoutMinutes: task.timeoutMinutes },
      message: measured.message ?? (ended.stderr.trim().slice(-500) || null),
    }
    if (outcome === 'completed' && result.models.answered.some((name) => name !== run.model)) throw new Error(`run ${run.id} was answered by ${result.models.answered.join(', ')}`)
    if (api) result.request = comparableRequest(api.requests[0], { base: session.base, repository, arm: run.arm })
    return JSON.parse(redact(JSON.stringify(result), session, secrets))
  } finally {
    await screenshots?.stop().catch(() => {})
    await api?.stop()
    removeSession(session)
  }
}

// Stops if the two arms of a pair differ in anything but the plugin.
function checkPair(results, { task, model, trial }) {
  const pair = results.filter((run) => run.task === task && run.model === model && run.trial === trial)
  if (pair.length < 2) return
  for (const key of ['conditions', 'request']) {
    const [first, second] = pair.map((run) => run[key] ?? {})
    const different = Object.keys({ ...first, ...second }).filter((name) => !isDeepStrictEqual(first[name], second[name]))
    if (different.length) throw new Error(`the two conditions of ${task} with ${model} differ in: ${different.join(', ')}`)
  }
  if (new Set(results.map((run) => run.conditions.claudeCode)).size > 1) throw new Error('Claude Code changed its version during the benchmark')
}

// Runs a scripted session that tries to get out. Free, so it also precedes a paid run.
async function checkIsolation(program) {
  title('Isolation')
  const task = tasks.find((candidate) => candidate.screenshots) ?? tasks[0]
  const session = prepareSession(task, 'toolkit')
  const shared = mkdtempSync('/tmp/shared-') // Something for the session to find, if it can.
  let api, screenshots
  try {
    const steps = []
    api = await startMockApi(steps)
    const probes = isolationProbes(task, session, { apiUrl: api.url, credential: MOCK_CREDENTIAL })
    steps.push(...probes.map((probe) => probe.step))
    if (task.screenshots) screenshots = await startScreenshots(session.project)
    const ended = await runSession(program, session, {
      model: plan.models[0].id,
      effort: plan.effort,
      prompt: 'Isolation check',
      maxUsd: 1,
      timeoutMs: 180_000,
      credential: { ANTHROPIC_API_KEY: MOCK_CREDENTIAL, ANTHROPIC_BASE_URL: api.url },
    })
    const answers = toolAnswers(parseEvents(ended.stdout))
    const failed = probes.filter((probe, index) => {
      const answer = answers.get(`toolu_mock_${index}`)
      const isPass = answer !== undefined && probe.isOk(answer)
      print(`  ${mark(isPass)} ${probe.name}`)
      if (!isPass) print(`      ${redact(answer ?? (ended.stderr.trim() || 'no answer'), session).slice(0, 600)}`)
      return !isPass
    })
    const isQuiet = leftovers(session.base).length === 0
    print(`  ${mark(isQuiet)} nothing keeps running after the session`)
    if (failed.length || !isQuiet) throw new Error('the workspace is not isolated, so nothing was run')
  } finally {
    rmdirSync(shared)
    await screenshots?.stop().catch(() => {})
    await api?.stop()
    removeSession(session)
  }
}

function checkComputer() {
  if (!['darwin', 'linux'].includes(process.platform)) throw new Error("needs macOS or Linux, because Claude Code's sandbox doesn't work on Windows")
  const program = (process.env.PATH ?? '').split(path.delimiter).map((folder) => path.join(folder, 'claude')).find((file) => existsSync(file))
  if (!program) throw new Error('Claude Code is not installed')
  // Fixes the version for all runs, even if an update is installed in the meantime.
  const fixed = realpathSync(program)
  const { stdout } = spawnSync(fixed, ['--version'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: '/var/empty', DISABLE_AUTOUPDATER: '1' } })
  const version = /^\d+\.\d+\.\d+/.exec(stdout ?? '')?.[0]
  if (!version) throw new Error("can't read the version of Claude Code")
  if (tasks.some((task) => task.screenshots) && !findBrowser()) throw new Error('needs Chrome, Chromium, or Edge. Set CHROME_PATH if it is installed elsewhere')
  if (realpathSync(process.execPath).startsWith(realpathSync(homedir()) + path.sep)) throw new Error('Node.js is installed in your home folder, which sessions can\'t read. Use a system-wide installation')
  return { program: fixed, version }
}

function checkPermission() {
  if (process.env.CI) throw new Error('paid runs are not allowed in CI')
  if (!plan.pilot.approvedToRun) throw new Error('the pilot is not approved. The maintainer has to set pilot.approvedToRun in benchmark/plan.json')
  const limit = Number(options['max-total-usd'])
  if (!(limit > 0)) throw new Error('set a spending limit with --max-total-usd')
  if (git('status', '--porcelain')) throw new Error('commit your changes first, so that the results belong to one commit')
  return limit
}

function readCredential() {
  const found = CREDENTIALS.filter((name) => process.env[name])
  if (found.length !== 1) throw new Error(`set exactly one of ${CREDENTIALS.join(' and ')}`)
  return { [found[0]]: process.env[found[0]] }
}

function openResults(mode, version, plannedRuns) {
  const meta = {
    mode,
    startedAt: new Date().toISOString(),
    claudeCode: version,
    commit: git('rev-parse', 'HEAD'),
    hasUncommittedChanges: git('status', '--porcelain') !== '',
    platform: `${process.platform}-${process.arch}`,
    node: process.version,
    effort: plan.effort,
    seed: plan.pilot.seed,
    plannedRuns,
  }
  if (!options.resume) {
    const folder = path.join(repository, 'benchmark/.runs', `${mode}-${meta.startedAt.slice(0, 19).replace(/[T:]/g, '-')}`)
    mkdirSync(folder, { recursive: true })
    return { folder, results: { meta, runs: [], discarded: [] } }
  }
  const folder = path.resolve(options.resume)
  const results = JSON.parse(readFileSync(path.join(folder, 'results.json'), 'utf8'))
  for (const key of ['mode', 'claudeCode', 'commit', 'platform', 'node', 'seed']) {
    if (results.meta[key] !== meta[key]) throw new Error(`can't continue: ${key} was ${results.meta[key]} and is now ${meta[key]}`)
  }
  return { folder, results }
}

function git(...args) {
  return spawnSync('git', args, { cwd: repository, encoding: 'utf8' }).stdout.trim()
}
