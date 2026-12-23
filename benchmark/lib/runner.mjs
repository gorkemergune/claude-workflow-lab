// Runs a list of sessions for one track and saves the results. All three tracks use
// this file, so they share the same isolation, measurements, and fairness checks.

import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { findBrowser } from './browser.mjs'
import { CONDITIONS, fetchThirdParty, skillVersion, THIRD_PARTY } from './conditions.mjs'
import { readCredential } from './credential.mjs'
import { gradeTask, measureCoverage, ownTests } from './grading.mjs'
import { assertCleanStart, assertNothingSeen } from './leaks.mjs'
import { startMockApi } from './mock-api.mjs'
import { createPatch, LEFT_OUT } from './patch.mjs'
import { modelName, report } from './report.mjs'
import { startScreenshots } from './screenshots.mjs'
import { isolationProbes, noteSteps, solutionSteps, toolAnswers } from './scripted.mjs'
import { copyOriginal, hashFolder, isWsl, leftovers, prepareSession, redact, removeSession, renewFolders, repository, runSession } from './session.mjs'
import { changedFiles, checkRules, checkStep, NOTE, promptFor, snapshot } from './steps.mjs'
import { beforeFirstChange, comparableRequest, conditions, hash, measure, parseEvents } from './stream.mjs'
import { measureStructure } from './structure.mjs'

const MOCK_CREDENTIAL = 'mock-credential-0000'
const MINUTES_TO_SPARE = 5 // for the sign-in, on top of a run's own time limit
const FINAL = ['completed', 'budget', 'timeout'] // Other outcomes are repeated, not scored.

export const print = (text = '') => console.log(text)
export const title = (text) => print(`\n${text}`)
export const mark = (isPass) => (isPass ? '[✓]' : '[×]')
export const row = (cells, widths) => print(`  ${cells.map((cell, i) => (widths[i] < 0 ? String(cell).padStart(-widths[i]) : String(cell).padEnd(widths[i]))).join('  ')}`.trimEnd())
// `done` is the number of stages that a stopped run has finished.
export const limitOf = (task, done = 0) => (task.stages ?? [task]).slice(done).reduce((sum, { maxUsd }) => sum + maxUsd, 0)
const minutesOf = (task, done = 0) => (task.stages ?? [task]).slice(done).reduce((sum, { timeoutMinutes }) => sum + timeoutMinutes, 0)
export const nameOf = (arm) => `${CONDITIONS[arm].letter} ${arm}`

// `choice` is what a later --resume needs to build the same list again. With `isBlind`, the
// screen doesn't show how a condition did, because the same person reviews the work later.
export async function executeRuns({ track, set, runs, tasks, effort, seed, choice = null, isMock, isBlind = false, maxTotal = Infinity, resume }) {
  if (!runs.length) throw new Error('there is nothing to run')
  const { program, version } = checkComputer(tasks)
  if (!isMock) checkPaid(maxTotal)
  // Read again before every run, because a sign-in can be renewed in the meantime.
  const credentialFor = (task, done = 0) => (isMock ? { CLAUDE_CODE_OAUTH_TOKEN: MOCK_CREDENTIAL } : readCredential({ minutes: minutesOf(task, done) + MINUTES_TO_SPARE }))
  const taskOf = (run) => tasks.find((task) => task.id === run.task)
  const [variable] = Object.keys(credentialFor(tasks[0]))

  print(`[ ] Claude Workflow Lab, ${track} track: ${isMock ? 'simulated run. No model is called' : 'paid run'}`)
  print(`    Claude Code ${version}${isMock ? '' : `, paid with ${variable === 'ANTHROPIC_API_KEY' ? 'an API key' : 'a Claude subscription'}`}`)
  fetchThirdParty(new Set(runs.filter(({ arm }) => CONDITIONS[arm].hasThirdParty).flatMap((run) => (taskOf(run).thirdParty ?? []).map((name) => name.split(':')[0]))))
  await checkIsolation(program, { tasks, model: runs[0].model, effort, variable, arm: runs.find(({ arm }) => arm === 'combined')?.arm ?? 'toolkit' })

  const { folder, results } = openResults({ track, set, mode: isMock ? 'mock' : 'paid', version, plannedRuns: runs.length, effort, seed, choice, resume })
  const save = () => {
    writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
    writeFileSync(path.join(folder, 'report.html'), report(results))
  }
  const again = `--resume ${path.relative(process.cwd(), folder)}`
  const discard = (run, details) => {
    setAside(folder, results, run, details)
    save()
  }
  if (results.active) discard(results.active, { outcome: 'interrupted', usd: null, message: 'The runner stopped during this run' })
  for (const run of results.runs) checkGroup(results.runs, run) // Continuing must not hide a difference.
  save()
  // Ends the session too, and leaves the run on record as interrupted.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(1))

  title('Runs')
  for (const [index, run] of runs.entries()) {
    if (results.runs.some(({ id }) => id === run.id)) continue
    const task = taskOf(run)
    const spent = spentSoFar(results, tasks)
    const done = doneStages(results, run)
    if (spent + limitOf(task, done) > maxTotal) {
      throw new Error(`stopped before run ${index + 1}: $${spent.toFixed(2)} is used, and the next run could pass the $${maxTotal} limit. Continue with a higher limit and ${again}`)
    }

    const credential = credentialFor(task, done)
    const spending = { usd: 0 } // since the last point where the run can go on
    results.active = { id: run.id, task: run.task, startedAt: new Date().toISOString() }
    save()
    if (done) print(`  ${index + 1}/${runs.length}  goes on with stage ${done + 1}`)
    const pause = (paused) => {
      results.paused = paused
      save()
    }
    let result
    try {
      result = await executeRun(run, task, { program, credential, isMock, folder, effort, spending, pause, done })
    } catch (error) {
      discard(run, { outcome: 'runner-error', usd: spending.usd, message: error.message })
      throw new Error(`run ${index + 1} can't be used: ${error.message}. It isn't counted. Continue later with ${again}`)
    }
    if (!FINAL.includes(result.outcome)) {
      discard(run, { ...result, usd: spending.usd })
      throw new Error(`run ${index + 1} ended with "${result.outcome}": ${result.message ?? 'no message'}. It isn't counted. Continue later with ${again}`)
    }
    results.runs.push(result)
    delete results.active
    delete results.paused
    save()
    rmSync(path.join(folder, 'paused'), { recursive: true, force: true })
    const skills = [...result.skill.loaded, ...result.skill.others]
    row(
      [`${index + 1}/${runs.length}`, run.task, modelName(run.model), nameOf(run.arm), isBlind ? 'finished' : `score ${result.score.toFixed(2)}`, `${(result.wallMs / 1000).toFixed(0)} s`, isMock ? '' : result.usd === null ? '$?' : `$${result.usd.toFixed(2)}`, skills.length && !isBlind ? `loaded ${skills.join(', ')}` : ''],
      [-5, 22, 12, 14, 10, -5, isMock ? 0 : -6, 0],
    )
    checkGroup(results.runs, run)
    if (result.usedCredits) throw new Error(`stopped after run ${index + 1}: your plan's own usage has run out, and requests are billed as usage credits. Continue after the limit resets with ${again}`)
  }
  save()
  title('Finished')
  print(`  ${path.relative(process.cwd(), path.join(folder, 'report.html'))}`)
  return { folder, results }
}

// Includes attempts that don't count, and the finished part of a run that was stopped. If a
// cost isn't known, the whole limit is assumed.
export function spentSoFar({ runs, discarded, paused }, tasks) {
  const taskOf = ({ task }) => tasks.find(({ id }) => id === task)
  const finished = paused ? (paused.usd ?? limitOf(taskOf(paused)) - limitOf(taskOf(paused), paused.done)) : 0
  return [...runs, ...discarded].reduce((sum, run) => sum + (run.usd ?? limitOf(taskOf(run), run.done)), finished)
}

// A long run can go on where a new session starts, because that session gets nothing but the
// project. These are the stages that it doesn't have to repeat.
const doneStages = ({ paused }, { id }) => (paused?.id === id ? paused.done : 0)
const savedState = (folder, { id }, done) => path.join(folder, 'paused', `${id}-${done}`)
const copyAll = (from, to) => cpSync(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true })

// An attempt that doesn't count stays on record, with its cost and everything it left behind.
export function setAside(folder, results, { id, task }, { outcome, usd, message }) {
  const attempt = results.discarded.filter((other) => other.id === id).length + 1
  const kept = path.join('discarded', `${id}-${attempt}`)
  const done = doneStages(results, { id })
  const isDone = (name) => Number(/^-stage-(\d+)/.exec(name.slice(id.length))?.[1] ?? Infinity) <= done
  const files = readdirSync(folder).filter((name) => name === id || name === `${id}.jsonl` || (name.startsWith(`${id}-`) && name.endsWith('.jsonl') && !isDone(name)))
  mkdirSync(path.join(folder, kept), { recursive: true })
  for (const name of files) renameSync(path.join(folder, name), path.join(folder, kept, name))
  // The finished stages still count, so what they left behind goes back to its place.
  if (done) copyAll(path.join(savedState(folder, { id }, done), 'artifacts'), path.join(folder, id))
  results.discarded.push({ id, task, outcome, usd, message, ...(done ? { done } : {}), files: kept.replaceAll(path.sep, '/') })
  delete results.active
}

// Most tasks have one prompt. Long-horizon tasks have several stages, which share one
// workspace. A stage continues the conversation or starts a new one, as the task says.
async function executeRun(run, task, { program, credential, isMock, folder, effort, spending, pause, done }) {
  const earlier = done ? JSON.parse(readFileSync(path.join(savedState(folder, run, done), 'state.json'), 'utf8')) : null
  const session = prepareSession(task, run.arm, earlier?.base)
  const removeAll = () => removeSession(session)
  process.once('exit', removeAll)
  const secrets = Object.values(credential)
  const stages = task.stages ?? [task]
  const steps = []
  const finished = earlier?.finished ?? []
  const pauses = earlier ? [...earlier.pauses, { stage: finished.length + 1, at: new Date().toISOString() }] : []
  let api, screenshots, conversation
  let request = earlier?.request
  try {
    if (isMock) api = await startMockApi(steps)
    const startHash = hashFolder(session.project)
    const original = path.join(session.base, 'original')
    copyOriginal(task, original)
    const artifacts = path.join(folder, run.id)

    assertCleanStart(task, session)
    if (earlier) {
      rmSync(session.project, { recursive: true })
      copyAll(path.join(savedState(folder, run, done), 'project'), session.project)
    }
    if (task.screenshots) screenshots = await startScreenshots(session.project)
    const countPictures = () => (screenshots ? (earlier?.screenshots ?? 0) + screenshots.count() : null)
    const testsAtStart = task.stages ? ownTests(original, path.join(session.base, 'scratch-start')).count : 0

    for (const [index, stage] of stages.entries()) {
      if (index < (earlier?.finished.length ?? 0)) continue
      const isTakingOver = Boolean(task.stages) && index > 0 && stage.session === 'new'
      if (isTakingOver) renewFolders(session, task, run.arm)
      const beforeStage = snapshot(session.project)
      const note = isTakingOver && existsSync(path.join(session.project, NOTE)) ? readFileSync(path.join(session.project, NOTE), 'utf8') : ''
      if (task.stages) {
        const isNew = index === 0 || stage.session === 'new'
        conversation = isNew ? { id: randomUUID(), isContinued: false, maxUsd: 0, before: null } : conversation
        conversation.maxUsd += stage.maxUsd
        if (isNew) steps.length = 0
      }
      const parts = []
      const extra = []
      for (const step of stage.steps) {
        if (isMock && step.name === 'work') steps.push(...solutionSteps(task, session, run.arm, index))
        if (isMock && step.name === 'handoff') steps.push(...noteSteps(session, index + 1))
        const command = step.command && CONDITIONS[run.arm].hasToolkit ? `workflow-lab:${step.command}` : null
        const before = snapshot(session.project)
        const name = [run.id, ...(task.stages ? [`stage-${index + 1}`] : []), ...(stage.steps.length > 1 ? [step.name] : [])].join('-')
        const log = path.join(folder, `${name}.jsonl`)
        const ended = await runSession(program, session, {
          model: run.model,
          effort,
          prompt: promptFor(step, CONDITIONS[run.arm].hasToolkit),
          // Claude Code counts what the whole conversation has cost so far.
          maxUsd: conversation?.maxUsd ?? stage.maxUsd,
          conversation,
          timeoutMs: Math.max(30_000, stage.timeoutMinutes * 60_000 - parts.reduce((sum, { wallMs }) => sum + wallMs, 0)),
          protectedFiles: task.protected,
          isWatched: isTakingOver && step.name === 'work',
          credential: isMock ? { ...credential, ANTHROPIC_BASE_URL: api.url } : credential,
          onOutput: (text) => appendFileSync(log, redact(text, session, secrets)),
        })
        const events = parseEvents(ended.stdout)
        if (api) request ??= comparableRequest(api.requests[0], { base: session.base, repository, plugins: session.plugins.length })
        const total = measure(events, { model: run.model, skill: task.skill ?? null, isTimeout: ended.isTimeout })
        const measured = conversation ? sinceLastStep(total, conversation) : total
        if (conversation) conversation.isContinued = true
        spending.usd = add(spending.usd, measured.usd)
        assertNothingSeen(task, toolAnswers(events))
        if (command) assertCommand(command, events, isMock && api.requests.at(-1))
        if (measured.usedCredits && !isMock && task.stages) throw new Error("your plan's own usage has run out, and requests are billed as usage credits")
        const start = isTakingOver && step.name === 'work' ? { beforeChange: ended.firstChange && { seconds: Math.round(ended.firstChange.ms / 1000), ...beforeFirstChange(parseEvents(ended.stdout.slice(0, ended.firstChange.printed)), { note }) } } : {}
        parts.push({ ...measured, ...start, wallMs: ended.wallMs, changed: ended.changedDuringRun, conditions: conditions(events), message: measured.message ?? (ended.stderr.trim().slice(-500) || null), command: command && step.command })
        extra.push(...checkStep(step, index + 1, { project: session.project, changed: changedFiles(before, snapshot(session.project)), answer: measured.message }))
        if (step.name === 'handoff' && existsSync(path.join(session.project, NOTE))) {
          mkdirSync(path.join(artifacts, `stage-${index + 1}`), { recursive: true })
          writeFileSync(path.join(artifacts, `stage-${index + 1}`, NOTE), redact(readFileSync(path.join(session.project, NOTE), 'utf8'), session, secrets))
        }
        if (parts.at(-1).outcome !== 'completed') break
      }
      const measured = { ...parts[0], ...sumUp(parts), message: parts[Math.min(parts.length - 1, stage.steps.findIndex(({ name }) => name === 'work'))].message }

      // The hidden checks run on a copy, after the session and its programs have ended.
      const project = path.join(session.base, `graded-${index + 1}`)
      cpSync(session.project, project, { recursive: true, filter: (file) => !LEFT_OUT.includes(path.basename(file)) })
      mkdirSync(artifacts, { recursive: true })
      writeFileSync(path.join(artifacts, 'work.patch'), redact(createPatch(original, project, path.join(session.base, `patch-${index + 1}`)), session, secrets))
      const graded = await gradeTask(task.folder, { project, original, scratch: path.join(session.base, `scratch-${index + 1}`), artifacts: task.stages ? path.join(artifacts, `stage-${index + 1}`) : artifacts, stage: index + 1 })
      const { outcome, conditions: started, changed, command: _, ...rest } = measured
      let upkeep = {}
      if (task.stages) {
        const tests = ownTests(project, path.join(session.base, `own-${index + 1}`))
        extra.push(...checkRules(index + 1, { project, changed: changedFiles(beforeStage, snapshot(session.project)), tests, testsBefore: finished.at(-1)?.tests ?? testsAtStart, isRepair: stage.kind.startsWith('debugging') }))
        upkeep = { tests: tests.count, structure: measureStructure(project) }
      }
      if (outcome === 'completed' && measured.models.answered.some((answered) => answered !== run.model)) throw new Error(`run ${run.id} was answered by ${measured.models.answered.join(', ')}`)
      finished.push({
        ...(task.stages ? { id: stage.id, isNewSession: index === 0 || stage.session === 'new' } : {}),
        ...rest,
        ...upkeep,
        outcome,
        score: outcome === 'completed' ? graded.score : 0,
        checks: [...graded.checks, ...extra],
        coverage: task.coverage ? measureCoverage(project, { folders: task.coverage, scratch: path.join(session.base, `coverage-${index + 1}`) }) : null,
        changed: parts.flatMap((part) => part.changed),
        conditions: started,
        project,
      })
      if (outcome !== 'completed') break
      // From here on, the next session needs only the project. If something stops the run
      // later, it can go on from this point. An earlier point stays until this one is complete.
      if (stages[index + 1]?.session === 'new') {
        const saved = savedState(folder, run, index + 1)
        rmSync(saved, { recursive: true, force: true })
        copyAll(session.project, path.join(saved, 'project'))
        copyAll(artifacts, path.join(saved, 'artifacts'))
        writeFileSync(path.join(saved, 'state.json'), JSON.stringify({ base: session.base, finished: finished.map(({ project: _, ...rest }) => rest), pauses, request, screenshots: countPictures() }))
        const usd = finished.reduce((sum, part) => add(sum, part.usd), 0)
        spending.usd = 0
        pause({ id: run.id, task: run.task, done: index + 1, usd })
      }
    }
    await screenshots?.stop()

    const last = finished.at(-1)
    const isSame = (file) => existsSync(path.join(last.project, file)) && readFileSync(path.join(last.project, file)).equals(readFileSync(path.join(original, file)))

    const { project: _, changed: __, conditions: started, ...measured } = last
    const result = {
      ...run,
      title: task.title,
      ...(task.stages ? { ...addUp(finished, stages.length), plannedStages: stages.length, stages: finished.map(({ project, changed, conditions, ...stage }) => stage) } : measured),
      ...(pauses.length ? { pauses } : {}),
      screenshots: countPictures(),
      protectedFiles: { changed: [...new Set(finished.flatMap(({ changed }) => changed))], differentAtEnd: task.protected.filter((file) => !isSame(file)) },
      conditions: { ...finished[0].conditions, effort, startHash, promptHash: hash(stages.map(({ steps: all }) => all.map(({ prompt }) => prompt))), maxUsd: limitOf(task), timeoutMinutes: stages.reduce((sum, stage) => sum + stage.timeoutMinutes, 0) },
    }
    if (api) result.request = request
    return JSON.parse(redact(JSON.stringify(result), session, secrets))
  } catch (error) {
    throw new Error(redact(error.message, session, secrets), { cause: error })
  } finally {
    await screenshots?.stop().catch(() => {})
    await api?.stop()
    process.off('exit', removeAll)
    removeSession(session)
  }
}

// A cost that isn't known stays unknown. It must not look like nothing.
const add = (sum, usd) => (sum === null || usd === null ? null : sum + usd)

// Claude Code reports the cost, tokens, and API time of the whole conversation, so the
// earlier steps are subtracted.
function sinceLastStep(total, conversation) {
  const before = conversation.before ?? { usd: 0, apiMs: 0, tokens: {} }
  conversation.before = total
  const { firstRequest, firstCached, ...tokens } = total.tokens
  const less = (now, then) => (now === null ? null : Math.max(0, now - (then ?? 0)))
  return {
    ...total,
    usd: less(total.usd, before.usd),
    apiMs: less(total.apiMs, before.apiMs),
    tokens: { ...Object.fromEntries(Object.entries(tokens).map(([key, value]) => [key, less(value, before.tokens[key])])), firstRequest, firstCached },
  }
}

// Stops if Claude Code didn't know the command. It would be sent as ordinary text then.
function assertCommand(command, events, request) {
  const start = events.find((event) => event.type === 'system' && event.subtype === 'init')
  if (!start?.slash_commands?.includes(command)) throw new Error(`Claude Code doesn't know /${command}`)
  if (request && !JSON.stringify(request.messages).includes(`/skills/${command.split(':')[1]}`)) throw new Error(`the instructions of ${command} didn't reach the model`)
}

// Adds up the measurements of several steps or stages.
function sumUp(parts) {
  const sum = (read) => parts.reduce((total, part) => total + (read(part) ?? 0), 0)
  const join = (read) => [...new Set(parts.flatMap(read))]
  const byTool = {}
  for (const { toolCalls } of parts) for (const [name, count] of Object.entries(toolCalls.byTool)) byTool[name] = (byTool[name] ?? 0) + count
  return {
    models: { requested: parts[0].models.requested, started: parts[0].models.started, answered: join((part) => part.models.answered), billed: join((part) => part.models.billed) },
    tokens: { ...Object.fromEntries(['input', 'cacheWrite', 'cacheRead', 'output'].map((key) => [key, sum((part) => part.tokens[key])])), firstRequest: parts[0].tokens.firstRequest, firstCached: parts[0].tokens.firstCached },
    usd: parts.reduce((total, part) => add(total, part.usd), 0),
    apiMs: sum((part) => part.apiMs),
    wallMs: sum((part) => part.wallMs),
    retries: sum((part) => part.retries),
    compactions: sum((part) => part.compactions),
    turns: sum((part) => part.turns),
    toolCalls: { total: sum((part) => part.toolCalls.total), byTool },
    denied: parts.flatMap((part) => part.denied),
    skill: {
      expected: parts[0].skill.expected,
      loaded: join((part) => part.skill.loaded),
      isActivated: parts.some((part) => part.skill.isActivated),
      others: join((part) => part.skill.others),
      started: join((part) => part.skill.started ?? part.command ?? []), // by the user, with a command
    },
    usedCredits: parts.some((part) => part.usedCredits),
    outcome: parts.at(-1).outcome,
  }
}

// Combines the stages of a long task. A stage that wasn't reached scores 0.
export function addUp(finished, planned) {
  const last = finished.at(-1)
  return {
    claudeCode: last.claudeCode,
    ...sumUp(finished),
    message: last.message,
    coverage: last.coverage,
    score: finished.reduce((total, { score }) => total + score, 0) / planned, // the average of all stages
    regressions: finished.slice(1).flatMap((stage, index) => {
      const worked = new Set(finished[index].checks.filter(({ kind, passed }) => kind !== 'skill' && passed).map(({ name }) => name))
      return stage.checks.filter(({ name, kind, passed }) => kind === 'earlier' && !passed && worked.has(name)).map(({ name }) => ({ stage: index + 2, name }))
    }),
    // What works at the end, and how the briefs, notes, and rules of all stages were.
    checks: [...last.checks, ...finished.slice(0, -1).flatMap(({ checks }) => checks.filter(({ isStep, isRule }) => isStep || isRule))],
  }
}

// Stops if the conditions of a task differ in anything but the plugins.
export function checkGroup(results, { task, model, trial }) {
  const group = results.filter((run) => run.task === task && run.model === model && run.trial === trial)
  for (const other of group.slice(1)) {
    for (const key of ['conditions', 'request']) {
      const [first, second] = [group[0][key] ?? {}, other[key] ?? {}]
      const different = Object.keys({ ...first, ...second }).filter((name) => !isDeepStrictEqual(first[name], second[name]))
      if (different.length) throw new Error(`${group[0].arm} and ${other.arm} of ${task} with ${model} differ in: ${different.join(', ')}`)
    }
  }
  if (new Set(results.map((run) => run.conditions.claudeCode)).size > 1) throw new Error('Claude Code changed its version during the benchmark')
}

// Runs a scripted session that tries to get out. Free, so it also precedes a paid run.
async function checkIsolation(program, { tasks, model, effort, variable, arm }) {
  title('Isolation')
  const task = tasks.find((candidate) => candidate.screenshots) ?? tasks[0]
  const session = prepareSession(task, arm)
  // What an earlier conversation in the same project could leave behind.
  for (const folder of [session.temp, session.home, session.config]) writeFileSync(path.join(folder, 'left-behind.txt'), 'LEFT')
  renewFolders(session, task, arm)
  // Something for the session to find, if it can.
  const shared = mkdtempSync('/tmp/shared-')
  const neighbour = mkdtempSync(path.join(path.dirname(session.base), 's-'))
  let api, screenshots
  try {
    const steps = []
    api = await startMockApi(steps)
    const probes = isolationProbes(task, session, { apiUrl: api.url, credential: MOCK_CREDENTIAL, neighbour })
    steps.push(...probes.map((probe) => probe.step))
    if (task.screenshots) screenshots = await startScreenshots(session.project)
    const ended = await runSession(program, session, {
      model,
      effort,
      prompt: 'Isolation check',
      maxUsd: 1,
      timeoutMs: 180_000,
      credential: { [variable]: MOCK_CREDENTIAL, ANTHROPIC_BASE_URL: api.url },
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
    rmSync(neighbour, { recursive: true, force: true })
    await screenshots?.stop().catch(() => {})
    await api?.stop()
    removeSession(session)
  }
}

function checkComputer(tasks) {
  if (!['darwin', 'linux'].includes(process.platform)) throw new Error("needs macOS, Linux, or WSL2, because Claude Code's sandbox doesn't work on Windows itself. See docs/COMMUNITY_BENCHMARK.md")
  const program = (process.env.PATH ?? '').split(path.delimiter).map((folder) => path.join(folder, 'claude')).find((file) => existsSync(file))
  if (!program) throw new Error('Claude Code is not installed')
  // Fixes the version for all runs, even if an update is installed in the meantime.
  const fixed = realpathSync(program)
  const { stdout } = spawnSync(fixed, ['--version'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: '/var/empty', DISABLE_AUTOUPDATER: '1' } })
  const version = /^\d+\.\d+\.\d+/.exec(stdout ?? '')?.[0]
  if (!version) throw new Error("can't read the version of Claude Code")
  if (tasks.some((task) => task.screenshots) && !findBrowser()) throw new Error('needs Chrome, Chromium, or Edge. Set CHROME_PATH if it is installed elsewhere')
  if (path.dirname(path.dirname(realpathSync(process.execPath))) === realpathSync(homedir())) throw new Error('Node.js is installed directly in your home folder, which sessions can\'t read. Move it into a folder of its own')
  return { program: fixed, version }
}

function checkPaid(limit) {
  if (process.env.CI) throw new Error('paid runs are not allowed in CI')
  if (!(limit > 0 && limit < Infinity)) throw new Error('set a spending limit with --max-total-usd')
  if (git('status', '--porcelain')) throw new Error('commit your changes first, so that the results belong to one commit')
}

function openResults({ track, set, mode, version, plannedRuns, effort, seed, choice, resume }) {
  const meta = {
    track,
    ...(set ? { set } : {}),
    mode,
    startedAt: new Date().toISOString(),
    claudeCode: version,
    commit: git('rev-parse', 'HEAD'),
    skillVersion: skillVersion(repository).version,
    hasUncommittedChanges: git('status', '--porcelain') !== '',
    platform: `${isWsl ? 'wsl2' : process.platform}-${process.arch}`,
    node: process.version,
    effort,
    seed,
    plannedRuns,
    ...(choice ? { choice, thirdParty: Object.fromEntries(Object.entries(THIRD_PARTY).map(([name, { commit }]) => [name, commit])) } : {}),
  }
  if (!resume) {
    const folder = path.join(repository, 'benchmark/.runs', `${mode}-${track}-${meta.startedAt.slice(0, 19).replace(/[T:]/g, '-')}`)
    mkdirSync(folder, { recursive: true })
    return { folder, results: { meta, runs: [], discarded: [] } }
  }
  const folder = path.resolve(resume)
  const results = JSON.parse(readFileSync(path.join(folder, 'results.json'), 'utf8'))
  for (const key of ['track', 'set', 'mode', 'claudeCode', 'commit', 'platform', 'node', 'effort', 'seed', 'plannedRuns']) {
    if (results.meta[key] !== meta[key]) throw new Error(`can't continue: ${key} was ${results.meta[key]} and is now ${meta[key]}`)
  }
  return { folder, results }
}

function git(...args) {
  return spawnSync('git', args, { cwd: repository, encoding: 'utf8' }).stdout.trim()
}
