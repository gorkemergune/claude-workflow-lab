// Prepares a blind review of finished work and reads the answers. The reviewer sees
// numbered copies in random order. Which condition is behind a number is only in
// results.json.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLUGIN_NAMES } from './conditions.mjs'
import { applyPatch } from './patch.mjs'
import { seededRandom, shuffle } from './plan.mjs'
import { copyOriginal } from './session.mjs'

export const RUBRIC = JSON.parse(readFileSync(fileURLToPath(new URL('../rubric.json', import.meta.url)), 'utf8'))
const blank = (part) => Object.fromEntries(Object.keys(RUBRIC[part]).map((key) => [key, null]))
const groupOf = ({ task, trial }) => (trial > 1 ? `${task}-${trial}` : task)

export function prepareReview(folder, results, tasks) {
  if (results.review) return
  const random = seededRandom(`${results.meta.seed}-review`)
  const labels = {}
  const form = { scale: RUBRIC.scale, questions: { code: RUBRIC.code, visual: RUBRIC.visual }, work: {}, feedback: { helped: '', gotInTheWay: '' }, isProjectContributor: null }
  for (const [group, runs] of Object.entries(Object.groupBy(results.runs, groupOf))) {
    const task = tasks.find(({ id }) => id === runs[0].task)
    form.work[group] = { own: task.review }
    labels[group] = {}
    shuffle(runs, random).forEach((run, index) => {
      const label = String(index + 1)
      labels[group][label] = run.id
      const target = path.join(folder, 'review', group, label)
      const artifacts = path.join(folder, run.id)
      const patch = readFileSync(path.join(artifacts, 'work.patch'), 'utf8')
      copyOriginal(task, path.join(target, 'project'))
      applyPatch(path.join(target, 'project'), patch)
      writeFileSync(path.join(target, 'changes.patch'), patch)
      // The answer could name a skill, which would give the condition away.
      const said = PLUGIN_NAMES.reduce((text, name) => text.replaceAll(new RegExp(`${name}(:[\\w-]+)?`, 'g'), '<skill>'), String(run.message ?? ''))
      writeFileSync(path.join(target, 'answer.md'), `${said}\n`)
      const pictures = readdirSync(artifacts, { recursive: true }).filter((file) => file.endsWith('.png'))
      for (const file of pictures) cpSync(path.join(artifacts, file), path.join(target, 'pictures', file))
      form.work[group][label] = { ...(task.hasCode === false ? {} : { code: blank('code') }), ...(task.isVisual ? { visual: blank('visual') } : {}), own: task.review.map(() => null) }
    })
  }
  mkdirSync(path.join(folder, 'review'), { recursive: true })
  writeFileSync(path.join(folder, 'review/review.json'), `${JSON.stringify(form, null, 2)}\n`)
  results.review = { labels }
  writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
}

// Returns the points for each run: { [id]: { code: 0–8 or null, visual: 0–8 or null, own: 0–2 each } }.
export function readReview(folder, results) {
  const file = path.join(folder, 'review/review.json')
  if (!results.review || !existsSync(file)) throw new Error('there is no review yet. Finish all runs first')
  const form = JSON.parse(readFileSync(file, 'utf8'))
  const problems = []
  const add = (answers, place) =>
    Object.entries(answers).reduce((sum, [key, value]) => {
      if (![0, 1, 2].includes(value)) problems.push(`${place}.${key}`)
      return sum + value
    }, 0)
  const points = {}
  for (const [group, labels] of Object.entries(results.review.labels)) {
    for (const [label, id] of Object.entries(labels)) {
      const { code, visual, own } = form.work[group][label]
      const place = `${group}.${label}`
      points[id] = { code: code ? add(code, `${place}.code`) : null, visual: visual ? add(visual, `${place}.visual`) : null, own: own.length ? add(own, `${place}.own`) : 0, ownMost: own.length * 2 }
    }
  }
  for (const key of ['helped', 'gotInTheWay']) if (!form.feedback[key]?.trim()) problems.push(`feedback.${key}`)
  if (typeof form.isProjectContributor !== 'boolean') problems.push('isProjectContributor')
  if (problems.length) throw new Error(`review.json isn't complete. Fill in:\n    ${problems.join('\n    ')}`)
  return { points, feedback: form.feedback, isProjectContributor: form.isProjectContributor }
}
