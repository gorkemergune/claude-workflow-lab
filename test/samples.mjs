// Placeholder results for tests. The values only have the right form. They aren't
// measurements, and they are written only to temporary folders.

import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ARMS = ['baseline', 'toolkit', 'third-party']
const tokens = { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 }
const checks = { passed: 1, total: 1 }
const run = () => ({ outcome: 'completed', score: 1, checks, skillChecks: checks, coverage: null, codeQuality: 1, visualQuality: null, skillQuality: { points: 1, most: 2 }, wallSeconds: 60, apiSeconds: 1, tokens, skillsLoaded: [] })

export const submission = (model, topics = ['debugging-stock', 'testing-shipping']) => ({
  $schema: '../../schema.json',
  date: '2030-01-15',
  platform: 'linux',
  claudeCode: '1.2.3',
  toolkitCommit: 'a'.repeat(40),
  thirdParty: { superpowers: 'b'.repeat(40), 'anthropic-skills': 'c'.repeat(40) },
  model,
  effort: 'medium',
  seed: 1,
  isProjectContributor: false,
  topics: topics.map((topic) => ({ topic, order: ARMS, runs: Object.fromEntries(ARMS.map((arm) => [arm, run()])) })),
  feedback: { helped: 'Nothing', gotInTheWay: 'Nothing' },
})

export function writeSubmission(root, name, result) {
  const folder = path.join(root, 'community-benchmarks/results', name)
  mkdirSync(path.join(folder, 'work'), { recursive: true })
  writeFileSync(path.join(folder, 'result.json'), JSON.stringify(result, null, 2))
  for (const { topic, runs } of result.topics) for (const arm of Object.keys(runs)) writeFileSync(path.join(folder, 'work', `${topic}-${arm}.patch`), '')
  return folder
}

// The runs of one task with one model: { baseline: 0.5, toolkit: 1 }, or a list of stage
// scores for each condition.
export const ownRuns = (task, model, scores) =>
  Object.entries(scores).map(([arm, score]) => ({
    id: `${task}-${arm}`,
    task,
    model,
    arm,
    trial: 1,
    score: Array.isArray(score) ? score.reduce((sum, one) => sum + one, 0) / score.length : score,
    ...(Array.isArray(score) ? { plannedStages: score.length, stages: score.map((one, index) => ({ id: `${index + 1}-stage`, score: one, isNewSession: index === 0 })), regressions: [] } : {}),
    wallMs: 60_000,
    tokens: { input: 1, cacheWrite: 1, cacheRead: 1, output: 1 },
  }))

export function writeRuns(folder, { track, set, mode = 'paid', runs, plannedRuns = runs.length, review }) {
  mkdirSync(folder, { recursive: true })
  const meta = { track, set, mode, startedAt: '2030-01-15T10:00:00.000Z', effort: 'medium', plannedRuns }
  writeFileSync(path.join(folder, 'results.json'), JSON.stringify({ meta, runs, discarded: [], review }))
  return folder
}
