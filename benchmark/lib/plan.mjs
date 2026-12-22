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
  return runs.map((run, index) => ({ id: `${String(index + 1).padStart(2, '0')}-${run.task}-${run.model}-${run.arm}`, ...run }))
}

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

export function estimatePilot(plan, tasks, runs) {
  const byId = Object.fromEntries(tasks.map((task) => [task.id, task]))
  const total = (size, filter = () => true) =>
    runs.filter(filter).reduce(
      (sum, run) => {
        const { start, toolkitFactor, tasks: numbers } = plan.pilot.estimate
        const { price } = plan.models.find((model) => model.id === run.model)
        const part = estimateRun({ start, toolkitFactor, ...numbers[run.task] }, price, run.arm, size)
        return { written: sum.written + part.written, read: sum.read + part.read, generated: sum.generated + part.generated, usd: sum.usd + part.usd }
      },
      { written: 0, read: 0, generated: 0, usd: 0 },
    )
  return { total, limit: runs.reduce((sum, run) => sum + byId[run.task].maxUsd, 0) }
}
