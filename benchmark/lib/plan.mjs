// Turns plan.json into an ordered list of runs and estimates what they use.

import { createHash } from 'node:crypto'

export function createRuns({ models, arms, pilot }, tasks) {
  const random = seededRandom(pilot.seed)
  const runs = []
  for (let trial = 1; trial <= pilot.trials; trial++) {
    for (const task of shuffle(tasks, random)) {
      for (const model of shuffle(models, random)) {
        // Both arms of a pair run back to back, so they see similar conditions.
        for (const arm of shuffle(arms, random)) runs.push({ task: task.id, model: model.id, arm, trial })
      }
    }
  }
  return numbered(runs)
}

// For the follow-up: every task once with every model. Both arms of a pair still run back to
// back. Chance doesn't choose which one is first, because with few pairs it could favour one
// arm. Instead, the two models of a task start with different arms, and each model starts with
// the baseline in half of its tasks, and also in half of its controls.
export function createBalancedRuns({ arms, followUp }, tasks) {
  const random = seededRandom(followUp.seed)
  const alternate = (group) => shuffle(group, random).map((task, index) => ({ task, first: index % 2 }))
  const order = shuffle([...alternate(tasks.filter(({ skill }) => skill)), ...alternate(tasks.filter(({ skill }) => !skill))], random)
  const runs = order.flatMap(({ task, first }) => {
    const pairs = followUp.models.map((model, index) => ({ model, own: (first + index) % 2 ? arms.toReversed() : arms }))
    return shuffle(pairs, random).flatMap(({ model, own }) => own.map((arm) => ({ task: task.id, model, arm, trial: 1 })))
  })
  return numbered(runs)
}

// The long-horizon comparison has one phase for each project, in the order of plan.json. Both
// arms of a pair run back to back, and each model starts once with each arm.
export function createLongRuns({ longHorizon }) {
  const { phases, models, arms, seed } = longHorizon
  const random = seededRandom(seed)
  const offset = Math.floor(random() * 2)
  const runs = phases.flatMap(({ task }, phase) => {
    const pairs = models.map((model, index) => ({ model, own: (phase + index + offset) % 2 ? arms.toReversed() : arms }))
    return shuffle(pairs, random).flatMap(({ model, own }) => own.map((arm) => ({ task, model, arm, trial: 1 })))
  })
  return numbered(runs)
}

const numbered = (runs) => runs.map((run, index) => ({ id: `${String(index + 1).padStart(2, '0')}-${run.task}-${run.model}-${run.arm}`, ...run }))

// For the other two tracks: all conditions of a task run one after the other, in random
// order, and the tasks are in random order too.
export function createGroups({ tasks, model, arms, trials = 1, seed }) {
  const random = seededRandom(seed)
  const runs = []
  for (let trial = 1; trial <= trials; trial++) {
    for (const task of shuffle(tasks, random)) for (const arm of shuffle(arms, random)) runs.push({ task: task.id, model, arm, trial })
  }
  return runs.map((run, index) => ({ id: `${String(index + 1).padStart(2, '0')}-${run.task}-${run.arm}`, ...run }))
}

export function shuffle(list, random) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function seededRandom(seed) {
  let count = 0
  return () => createHash('sha256').update(`${seed}:${count++}`).digest().readUInt32BE() / 2 ** 32
}

// Planning numbers, not measurements. A session sends its whole context again on
// every turn. New text is written to the cache once and then read from it.
export function estimateRun(assumptions, price, arm, size) {
  const { turns, tokensPerTurn, output } = assumptions
  const factor = { low: 0.6, expected: 1, high: 1.8 }[size] * (arm === 'toolkit' ? assumptions.toolkitFactor : 1)
  const count = Math.round(turns * factor)
  const written = Math.round(assumptions.start + count * tokensPerTurn)
  const read = Math.round(count * (assumptions.start + (count * tokensPerTurn) / 2))
  const generated = Math.round(output * factor)
  const usd = (written * price.cacheWrite + read * price.cacheRead + generated * price.output) / 1e6
  return { written, read, generated, usd }
}

// `set` is the part of plan.json that the runs belong to, such as plan.pilot.
export function estimateRuns(plan, set, tasks, runs) {
  const byId = Object.fromEntries(tasks.map((task) => [task.id, task]))
  const total = (size, filter = () => true) =>
    runs.filter(filter).reduce(
      (sum, run) => {
        const { start, toolkitFactor, tasks: numbers } = set.estimate
        const { price } = plan.models.find((model) => model.id === run.model)
        const part = estimateRun({ start, toolkitFactor, ...numbers[run.task] }, price, run.arm, size)
        return { written: sum.written + part.written, read: sum.read + part.read, generated: sum.generated + part.generated, usd: sum.usd + part.usd }
      },
      { written: 0, read: 0, generated: 0, usd: 0 },
    )
  return { total, limit: runs.reduce((sum, run) => sum + byId[run.task].maxUsd, 0) }
}

// Planning numbers for long tasks, scaled up from the runs of the follow-up. A stage that
// continues the conversation also sends everything again that was said before it.
export function estimateLongRun({ estimate, tasks }, price, { task, arm }, size) {
  const { start, stage, step, sizes, factors, toolkitFactor } = estimate
  const total = { written: 0, read: 0, generated: 0, seconds: 0 }
  let context = 0
  tasks.find(({ id }) => id === task).stages.forEach(({ session, brief, handoff }, index) => {
    if (index === 0 || session === 'new') total.written += context = start
    const factor = sizes[task][index] * factors[size] * (arm === 'toolkit' ? toolkitFactor : 1)
    const add = ({ output, written, requests, seconds }, scale, count) => {
      total.read += requests * count * (context + (written * scale) / 2)
      total.written += written * scale
      total.generated += output * scale
      total.seconds += seconds * scale
      context += written * scale
    }
    if (brief) add(step, 1, 1)
    add(stage, factor, Math.sqrt(factor)) // A larger stage has longer steps, and not only more of them.
    if (handoff) add(step, 1, 1)
  })
  return { ...total, usd: (total.written * price.cacheWrite + total.read * price.cacheRead + total.generated * price.output) / 1e6 }
}

export function estimateLongRuns(plan, tasks, runs, size) {
  const sum = { written: 0, read: 0, generated: 0, seconds: 0, usd: 0 }
  for (const run of runs) {
    const { price } = plan.models.find(({ id }) => id === run.model)
    for (const [key, value] of Object.entries(estimateLongRun({ estimate: plan.longHorizon.estimate, tasks }, price, run, size))) sum[key] += value
  }
  return sum
}
