// Track 2, the long-horizon benchmark. Each task has several stages in one workspace, and
// some stages start a new session. See docs/LONG_HORIZON.md.
//
//   node benchmark/long-horizon.mjs                                    shows the phases and stages. Runs nothing
//   node benchmark/long-horizon.mjs --phase metering                   shows the plan of one phase. Runs nothing
//   … --mock                                                           rehearses without a model
//   … --paid --max-total-usd <n>                                       runs it. Costs money
//   node benchmark/long-horizon.mjs --resume <folder> --paid --max-total-usd <n>
//   node benchmark/long-horizon.mjs --finish <folder>                  adds the points of the blind review
//
// A phase is one project with both models. Rehearsals can also try something else:
//
//   … --model <id> --mock                                              only one model
//   … --tasks <a,b> --conditions <a,b,…> --trials <n> --effort <level> --mock

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { CONDITIONS, skillVersion } from './lib/conditions.mjs'
import { readTask } from './lib/grading.mjs'
import { createGroups, createLongRuns, estimateLongRuns } from './lib/plan.mjs'
import { modelName, report } from './lib/report.mjs'
import { prepareReview, readReview } from './lib/review.mjs'
import { executeRuns, limitOf, mark, nameOf, print, row, title } from './lib/runner.mjs'
import { isWsl, repository } from './lib/session.mjs'

const { values: options } = parseArgs({
  options: {
    phase: { type: 'string' },
    model: { type: 'string' },
    tasks: { type: 'string' },
    conditions: { type: 'string' },
    trials: { type: 'string', default: '1' },
    effort: { type: 'string' },
    mock: { type: 'boolean', default: false },
    paid: { type: 'boolean', default: false },
    'max-total-usd': { type: 'string' },
    resume: { type: 'string' },
    finish: { type: 'string' },
  },
})
const plan = JSON.parse(readFileSync(path.join(repository, 'benchmark/plan.json'), 'utf8'))
const { phases, arms } = plan.longHorizon
const names = phases.map(({ task }) => task)
const tasks = names.map((id) => readTask(path.join(repository, 'benchmark/long-horizon', id)))
const minutesOf = (task) => task.stages.reduce((sum, { timeoutMinutes }) => sum + timeoutMinutes, 0)
const readResults = (folder) => JSON.parse(readFileSync(path.join(folder, 'results.json'), 'utf8'))

try {
  if (options.finish) finish(path.resolve(options.finish))
  else if (options.phase || options.model || options.resume) await start()
  else showTasks()
} catch (error) {
  console.error(`\n[×] ${error.message}`)
  process.exitCode = 1
}

function showTasks() {
  print('[ ] Claude Workflow Lab, long-horizon track. Nothing has been run.')
  for (const [number, task] of tasks.entries()) {
    title(`Phase ${number + 1}, ${task.id}: ${task.title}`)
    for (const [index, stage] of task.stages.entries()) row([index + 1, stage.title, stage.kind, index && stage.session === 'new' ? 'new session' : ''], [-2, 52, 26, 0])
  }
  title('Next')
  print(`  node benchmark/long-horizon.mjs --phase ${names[0]}`)
}

async function start() {
  if (options.mock && options.paid) fail('choose either --mock or --paid')
  const saved = options.resume && readResults(options.resume).meta
  const choice = saved?.choice ?? (options.phase ? choosePhase() : chooseFreely())
  const { runs, chosen, effort, seed } = choice.phase ? planPhase(choice) : planFreely(choice, saved?.seed)

  if (!options.mock && !options.paid) return showPlan({ chosen, choice, runs, effort })
  if (options.paid) {
    // The paid comparison is fixed, so nothing about it can be chosen here.
    if (!choice.phase || choice.model) fail(`a paid run needs --phase ${names.join(' or --phase ')}, with both models`)
    if (!phases.find(({ task }) => task === choice.phase).approvedToRun) fail(`the phase ${choice.phase} is not approved. The maintainer has to set its "approvedToRun" in benchmark/plan.json`)
    const { version, changed } = skillVersion(repository)
    if (version !== plan.longHorizon.skillVersion || changed.length) fail(`this comparison uses the skills of version ${plan.longHorizon.skillVersion}, but the plugin has ${version}${changed.length ? ` with changes in ${changed.join(', ')}` : ''}`)
    if (!isWsl) fail('paid runs of this track belong on the Windows desktop, in WSL2. See docs/WINDOWS.md')
  }
  // The screen doesn't show how a condition did, because people review the work later.
  const { folder, results } = await executeRuns({ track: 'long-horizon', runs, tasks: chosen, effort, seed, choice, isMock: options.mock, isBlind: options.paid, maxTotal: options.paid ? Number(options['max-total-usd']) : Infinity, resume: options.resume })
  prepareReview(folder, results, chosen)
  const shown = path.relative(process.cwd(), folder)
  title('Next')
  print(`  1. Look at the numbered copies in ${shown}/review and answer the questions in review.json.`)
  print('     They are in random order. Look at results.json and report.html only afterwards.')
  print(`  2. node benchmark/long-horizon.mjs --finish ${shown}`)
}

function choosePhase() {
  if (!names.includes(options.phase)) fail(`choose --phase ${names.join(' or --phase ')}`)
  if (options.tasks || options.conditions || options.trials !== '1' || options.effort) fail('a phase is fixed. Leave out --tasks, --conditions, --trials, and --effort')
  if (options.model && !plan.longHorizon.models.includes(options.model)) fail(`choose --model ${plan.longHorizon.models.join(' or --model ')}`)
  return { phase: options.phase, ...(options.model ? { model: options.model } : {}) }
}

function planPhase({ phase, model }) {
  const runs = createLongRuns(plan).filter((run) => run.task === phase && (!model || run.model === model))
  return { runs, chosen: tasks.filter(({ id }) => id === phase), effort: plan.effort, seed: plan.longHorizon.seed }
}

function chooseFreely() {
  return { tasks: options.tasks?.split(',') ?? names, arms: options.conditions?.split(',') ?? arms, model: options.model, effort: options.effort ?? plan.effort, trials: Number(options.trials) }
}

function planFreely(choice, savedSeed) {
  const chosen = choice.tasks.map((id) => tasks.find((task) => task.id === id) ?? fail(`there is no task called ${id}`))
  if (!plan.models.some(({ id }) => id === choice.model)) fail(`choose a model with --model: ${plan.models.map(({ id }) => id).join(', ')}`)
  if (choice.arms.length < 2 || !choice.arms.includes('baseline') || choice.arms.some((arm) => !Object.hasOwn(CONDITIONS, arm))) fail(`choose baseline and at least one other condition: ${Object.keys(CONDITIONS).join(', ')}`)
  if (!['low', 'medium', 'high', 'xhigh', 'max'].includes(choice.effort)) fail(`there is no effort level called ${choice.effort}`)
  if (!Number.isInteger(choice.trials) || choice.trials < 1) fail('--trials needs a whole number')
  const seed = savedSeed ?? Math.floor(Math.random() * 1e9)
  return { runs: createGroups({ tasks: chosen, model: choice.model, arms: choice.arms, trials: choice.trials, seed }), chosen, effort: choice.effort, seed }
}

function showPlan({ chosen, choice, runs, effort }) {
  print('[ ] Claude Workflow Lab, long-horizon track. Nothing has been run.')
  title(`${runs.length} runs${choice.phase ? `, phase ${choice.phase}` : ''}, effort ${effort}`)
  for (const task of chosen) row([task.id, `${task.stages.length} stages, up to ${minutesOf(task)} min and $${limitOf(task).toFixed(2)} each`], [14, 0])
  title('Order')
  for (const { id, task, model, arm } of runs) row([Number(id.slice(0, 2)), task, modelName(model), nameOf(arm)], [-2, 14, 12, 0])

  title('Estimate. These are assumptions from plan.json, not measurements')
  const widths = [22, -10, -10, -10]
  const sizes = ['low', 'expected', 'high']
  const estimate = (size, filter = () => true) => estimateLongRuns(plan, chosen, runs.filter(filter), size)
  const line = (label, show, filter) => row([label, ...sizes.map((size) => show(estimate(size, filter)))], widths)
  const millions = (value) => `${(value / 1e6).toFixed(2)} M`
  const dollars = ({ usd }) => `$${usd.toFixed(2)}`
  row(['', 'Low', 'Expected', 'High'], widths)
  line('Read from the cache', ({ read }) => millions(read))
  line('Written to the cache', ({ written }) => millions(written))
  line('Output', ({ generated }) => millions(generated))
  line('Hours', ({ seconds }) => (seconds / 3600).toFixed(1))
  line('Cost', dollars)
  for (const model of [...new Set(runs.map((run) => run.model))]) line(`  ${modelName(model)}`, dollars, (run) => run.model === model)
  const most = runs.reduce((sum, run) => sum + limitOf(chosen.find(({ id }) => id === run.task)), 0)
  print(`  The limits for single runs add up to $${most.toFixed(2)}. --max-total-usd stops earlier.`)

  title('Next')
  print('  Add --mock to rehearse without a model.')
  if (choice.phase && !choice.model) print(`  Add --paid --max-total-usd <n> to run it. ${phases.find(({ task }) => task === choice.phase).approvedToRun ? 'Approved' : 'Not approved yet, so it refuses to start'}`)
}

// Adds the points of the blind review, which ends the blinding.
function finish(folder) {
  const results = readResults(folder)
  if (results.meta.track !== 'long-horizon') fail('this folder belongs to another track')
  if (results.runs.length !== results.meta.plannedRuns) fail(`only ${results.runs.length} of ${results.meta.plannedRuns} runs are finished`)
  const { points, feedback, isProjectContributor } = readReview(folder, results)
  results.review = { ...results.review, points, feedback, isProjectContributor }
  writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
  writeFileSync(path.join(folder, 'report.html'), report(results))
  print(`${mark(true)} The review is complete. Now you can open ${path.relative(process.cwd(), path.join(folder, 'report.html'))}`)
}

function fail(message) {
  throw new Error(message)
}
