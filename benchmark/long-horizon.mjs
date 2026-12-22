// Track 2, the long-horizon benchmark. Each task has several stages in one workspace, and
// some stages start a new session. See docs/LONG_HORIZON.md.
//
//   node benchmark/long-horizon.mjs                                    shows the tasks. Runs nothing
//   node benchmark/long-horizon.mjs --model <id>                       shows the plan. Runs nothing
//   … --tasks <a,b> --conditions <a,b,…> --trials <n>                  changes the plan
//   … --mock                                                           rehearses without a model
//   … --paid --max-total-usd <n>                                       runs it. Costs money
//   node benchmark/long-horizon.mjs --resume <folder> --paid --max-total-usd <n>

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { CONDITIONS } from './lib/conditions.mjs'
import { readTask } from './lib/grading.mjs'
import { createGroups } from './lib/plan.mjs'
import { modelName } from './lib/report.mjs'
import { executeRuns, limitOf, nameOf, print, row, title } from './lib/runner.mjs'
import { isWsl, repository } from './lib/session.mjs'

const { values: options } = parseArgs({
  options: {
    model: { type: 'string' },
    tasks: { type: 'string' },
    conditions: { type: 'string' },
    trials: { type: 'string', default: '1' },
    effort: { type: 'string' },
    mock: { type: 'boolean', default: false },
    paid: { type: 'boolean', default: false },
    'max-total-usd': { type: 'string' },
    resume: { type: 'string' },
  },
})
const plan = JSON.parse(readFileSync(path.join(repository, 'benchmark/plan.json'), 'utf8'))
const tasks = plan.longHorizon.tasks.map((id) => readTask(path.join(repository, 'benchmark/long-horizon', id)))
const minutesOf = (task) => task.stages.reduce((sum, { timeoutMinutes }) => sum + timeoutMinutes, 0)

try {
  if (!options.model && !options.resume) showTasks()
  else await start()
} catch (error) {
  console.error(`\n[×] ${error.message}`)
  process.exitCode = 1
}

function showTasks() {
  print('[ ] Claude Workflow Lab, long-horizon track. Nothing has been run.')
  for (const task of tasks) {
    title(`${task.id}: ${task.title}`)
    for (const [index, stage] of task.stages.entries()) row([index + 1, stage.title, stage.kind, index && stage.session === 'new' ? 'new session' : ''], [-2, 52, 26, 0])
  }
  title('Next')
  print(`  node benchmark/long-horizon.mjs --model ${plan.models[0].id}`)
}

async function start() {
  const saved = options.resume && JSON.parse(readFileSync(path.join(options.resume, 'results.json'), 'utf8')).meta
  const choice = saved?.choice ?? {
    tasks: options.tasks?.split(',') ?? plan.longHorizon.tasks,
    arms: options.conditions?.split(',') ?? plan.longHorizon.arms,
    model: options.model,
    effort: options.effort ?? plan.effort,
    trials: Number(options.trials),
  }
  const chosen = choice.tasks.map((id) => tasks.find((task) => task.id === id) ?? fail(`there is no task called ${id}`))
  if (!plan.models.some(({ id }) => id === choice.model)) fail(`choose a model with --model: ${plan.models.map(({ id }) => id).join(', ')}`)
  if (choice.arms.length < 2 || !choice.arms.includes('baseline') || choice.arms.some((arm) => !Object.hasOwn(CONDITIONS, arm))) fail(`choose baseline and at least one other condition: ${Object.keys(CONDITIONS).join(', ')}`)
  if (!['low', 'medium', 'high', 'xhigh', 'max'].includes(choice.effort)) fail(`there is no effort level called ${choice.effort}`)
  if (!Number.isInteger(choice.trials) || choice.trials < 1) fail('--trials needs a whole number')
  if (options.mock && options.paid) fail('choose either --mock or --paid')

  const seed = saved?.seed ?? Math.floor(Math.random() * 1e9)
  const runs = createGroups({ tasks: chosen, model: choice.model, arms: choice.arms, trials: choice.trials, seed })
  if (!options.mock && !options.paid) return showPlan({ chosen, choice, runs })
  if (options.paid && !plan.longHorizon.approvedToRun) fail('this track is not approved. The maintainer has to set longHorizon.approvedToRun in benchmark/plan.json')
  if (options.paid && !isWsl) fail('paid runs of this track belong on the Windows desktop, in WSL2. See docs/LONG_HORIZON.md')
  await executeRuns({ track: 'long-horizon', runs, tasks: chosen, effort: choice.effort, seed, choice, isMock: options.mock, maxTotal: options.paid ? Number(options['max-total-usd']) : Infinity, resume: options.resume })
}

function showPlan({ chosen, choice, runs }) {
  print('[ ] Claude Workflow Lab, long-horizon track. Nothing has been run.')
  title(`${runs.length} runs with ${modelName(choice.model)}, effort ${choice.effort}`)
  for (const task of chosen) row([task.id, `${task.stages.length} stages, up to ${minutesOf(task)} min and $${limitOf(task).toFixed(2)} each`], [14, 0])
  title('Conditions')
  for (const arm of choice.arms) row([nameOf(arm), CONDITIONS[arm].name], [14, 0])
  title('Limits')
  const sum = (read) => runs.reduce((total, run) => total + read(chosen.find(({ id }) => id === run.task)), 0)
  print(`  All runs together can't pass $${sum(limitOf).toFixed(2)} and ${(sum(minutesOf) / 60).toFixed(1)} hours. These are limits, not estimates.`)
  title('Next')
  print('  Add --mock to rehearse without a model.')
  print(`  Add --paid --max-total-usd ${Math.ceil(sum(limitOf))} to run it. ${plan.longHorizon.approvedToRun ? 'Approved' : 'Not approved yet, so it refuses to start'}`)
}

function fail(message) {
  throw new Error(message)
}
