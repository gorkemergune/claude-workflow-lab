// Track 1, the controlled benchmark. Runs one set of tasks, with and without the plugin:
// the pilot, or the harder follow-up.
//
//   node benchmark/run.mjs --set follow-up              shows the plan. Runs nothing
//   node benchmark/run.mjs --commands                   also shows every command
//   node benchmark/run.mjs --mock [--task <name>]       full rehearsal without a model
//   node benchmark/run.mjs --paid --max-total-usd <n>   the real runs. Costs money
//   node benchmark/run.mjs --paid --max-total-usd <n> --resume <folder>
//
// Without --set, it is the pilot.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { readTask } from './lib/grading.mjs'
import { createBalancedRuns, createRuns, estimateRuns } from './lib/plan.mjs'
import { modelName } from './lib/report.mjs'
import { executeRuns, print, row, title } from './lib/runner.mjs'
import { command, repository } from './lib/session.mjs'

const { values: options } = parseArgs({
  options: {
    set: { type: 'string', default: 'pilot' },
    mock: { type: 'boolean' },
    paid: { type: 'boolean' },
    commands: { type: 'boolean' },
    task: { type: 'string' },
    'max-total-usd': { type: 'string' },
    resume: { type: 'string' },
  },
})
const plan = JSON.parse(readFileSync(path.join(repository, 'benchmark/plan.json'), 'utf8'))
const SETS = {
  pilot: { part: 'pilot', tasks: plan.pilot.tasks, create: createRuns },
  'follow-up': { part: 'followUp', tasks: [...plan.followUp.tasks, ...plan.followUp.controls], create: createBalancedRuns },
}
if (!Object.hasOwn(SETS, options.set)) {
  console.error(`[×] choose --set ${Object.keys(SETS).join(' or ')}`)
  process.exit(1)
}
const set = plan[SETS[options.set].part]
const tasks = SETS[options.set].tasks.map((id) => readTask(path.join(repository, 'benchmark/tasks', id)))
const runs = SETS[options.set].create(plan, tasks)
const taskOf = (run) => tasks.find((task) => task.id === run.task)

try {
  if (options.mock && options.paid) throw new Error('choose either --mock or --paid')
  if (options.task && !options.mock) throw new Error('--task works only with --mock')
  if (options.paid && !set.approvedToRun) throw new Error(`the ${options.set} is not approved. The maintainer has to set ${SETS[options.set].part}.approvedToRun in benchmark/plan.json`)
  const selected = runs.filter((run) => !options.task || run.task === options.task)
  if (!selected.length) throw new Error(`there is no task called ${options.task}`)
  if (options.mock || options.paid) {
    await executeRuns({ track: 'controlled', set: options.set, runs: selected, tasks, effort: plan.effort, seed: set.seed, isMock: options.mock, maxTotal: options.paid ? Number(options['max-total-usd']) : Infinity, resume: options.resume })
  } else showPlan()
} catch (error) {
  console.error(`\n[×] ${error.message}`)
  process.exitCode = 1
}

function showPlan() {
  const { total, limit } = estimateRuns(plan, set, tasks, runs)
  const models = plan.models.filter(({ id }) => runs.some(({ model }) => model === id))
  print(`[ ] Claude Workflow Lab: ${options.set} plan. Nothing has been run.`)

  title(`${runs.length} runs: ${models.length} models x ${plan.arms.length} conditions x ${tasks.length} tasks, effort ${plan.effort}`)
  for (const task of tasks) row([task.id, task.skill ?? 'none fits', `up to ${task.timeoutMinutes} min and $${task.maxUsd.toFixed(2)} each`], [18, 15, 0])

  title(`Order (seed ${set.seed})`)
  runs.forEach((run, index) => row([index + 1, run.task, modelName(run.model), run.arm], [-2, 18, 12, 0]))

  title('Estimate. These are assumptions from plan.json, not measurements')
  row(['', 'Low', 'Expected', 'High'], [22, -10, -10, -10])
  const sizes = ['low', 'expected', 'high'].map((size) => total(size))
  const millions = (value) => `${(value / 1e6).toFixed(2)} M`
  row(['Read from the cache', ...sizes.map(({ read }) => millions(read))], [22, -10, -10, -10])
  row(['Written to the cache', ...sizes.map(({ written }) => millions(written))], [22, -10, -10, -10])
  row(['Output', ...sizes.map(({ generated }) => millions(generated))], [22, -10, -10, -10])
  row(['Cost', ...sizes.map(({ usd }) => `$${usd.toFixed(2)}`)], [22, -10, -10, -10])
  for (const model of models) row([`  ${modelName(model.id)}`, ...['low', 'expected', 'high'].map((size) => `$${total(size, (run) => run.model === model.id).usd.toFixed(2)}`)], [22, -10, -10, -10])
  print(`  The limits for single runs add up to $${limit.toFixed(2)}. --max-total-usd stops the ${options.set} earlier.`)

  if (options.commands) {
    title('Commands. Each runs in a new folder, with only the variables listed in lib/session.mjs')
    for (const run of runs) {
      const task = taskOf(run)
      const session = { settings: '<session>/settings.json', plugins: run.arm === 'toolkit' ? [{ folder: '<session>/config/plugins/workflow-lab' }] : [] }
      const quote = (text) => (/^[\w./=,<>-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`)
      print(`\n# ${run.id}\nclaude ${command(session, { model: run.model, effort: plan.effort, prompt: task.prompt, maxUsd: task.maxUsd }).map(quote).join(' ')}`)
    }
  }
  title('Next')
  print(`  node benchmark/run.mjs --set ${options.set} --mock                       rehearse without a model`)
  print(`  node benchmark/run.mjs --set ${options.set} --paid --max-total-usd <n>   start the ${options.set}. ${set.approvedToRun ? 'Approved' : 'Not approved yet, so it refuses to start'}`)
}
