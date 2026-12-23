// Prepares a blind review of finished work and reads the answers. The reviewer sees
// numbered copies in random order. Which condition is behind a number is only in
// results.json.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLUGIN_NAMES } from './conditions.mjs'
import { applyPatch } from './patch.mjs'
import { seededRandom, shuffle } from './plan.mjs'
import { copyOriginal, repository } from './session.mjs'
import { NOTE } from './steps.mjs'

export const RUBRIC = JSON.parse(readFileSync(fileURLToPath(new URL('../rubric.json', import.meta.url)), 'utf8'))
const blank = (part) => Object.fromEntries(Object.keys(RUBRIC[part]).map((key) => [key, null]))
const groupOf = ({ task, trial }) => (trial > 1 ? `${task}-${trial}` : task)
const partsOf = (task) => [...(task.hasCode === false ? [] : ['code']), ...(task.stages ? ['architecture', 'handoff'] : []), ...(task.isVisual ? ['visual'] : [])]
// "handoff" alone is an ordinary word, and every condition was asked for HANDOFF.md.
const SKILLS = readdirSync(path.join(repository, 'plugins/workflow-lab/skills')).filter((name) => name.includes('-'))

// Takes out what could give the condition or the model away: names of plugins, skills, and
// models. All leave the same mark, so that the mark itself isn't a hint. The style of a text
// can still be one, and nothing can be done about that.
const NAMES = new RegExp(
  [
    ...PLUGIN_NAMES.map((name) => `/?${name}(?::[\\w-]+)?`),
    ...SKILLS.map((name) => `/?\\b${name}\\b`),
    '\\bclaude[- ](?:opus|sonnet|haiku|code)(?:[- ]\\d+(?:[.-]\\d+)?)?',
    '\\b(?:opus|sonnet|haiku)[- ]\\d+(?:[.-]\\d+)?',
    '\\bclaude\\b',
  ].join('|'),
  'gi',
)
export const anonymous = (text) => text.replaceAll(NAMES, '[name removed]')
function makeAnonymous(folder) {
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(md|m?js|json|txt|html|css)$/.test(entry.name)) continue
    const file = path.join(entry.parentPath, entry.name)
    const text = readFileSync(file, 'utf8')
    if (anonymous(text) !== text) writeFileSync(file, anonymous(text))
  }
}

export function prepareReview(folder, results, tasks) {
  if (results.review) return
  const random = seededRandom(`${results.meta.seed}-review`)
  const labels = {}
  const parts = [...new Set(results.runs.flatMap((run) => partsOf(tasks.find(({ id }) => id === run.task))))]
  const form = { scale: RUBRIC.scale, questions: Object.fromEntries((tasks.some(({ stages }) => stages) ? parts : ['code', 'visual']).map((part) => [part, RUBRIC[part]])), work: {}, feedback: { helped: '', gotInTheWay: '' }, isProjectContributor: null }
  for (const [group, runs] of Object.entries(Object.groupBy(results.runs, groupOf))) {
    const task = tasks.find(({ id }) => id === runs[0].task)
    const own = task.review ?? []
    form.work[group] = { own }
    labels[group] = {}
    shuffle(runs, random).forEach((run, index) => {
      const label = String(index + 1)
      labels[group][label] = run.id
      const target = path.join(folder, 'review', group, label)
      const artifacts = path.join(folder, run.id)
      const patch = readFileSync(path.join(artifacts, 'work.patch'), 'utf8')
      copyOriginal(task, path.join(target, 'project'))
      applyPatch(path.join(target, 'project'), patch)
      makeAnonymous(path.join(target, 'project'))
      writeFileSync(path.join(target, 'changes.patch'), anonymous(patch))
      writeFileSync(path.join(target, 'answer.md'), `${anonymous(String(run.message ?? ''))}\n`)
      const files = readdirSync(artifacts, { recursive: true })
      // The notes as the next session got them, such as notes/after-stage-3.md.
      for (const file of files.filter((name) => path.basename(name) === NOTE)) {
        mkdirSync(path.join(target, 'notes'), { recursive: true })
        writeFileSync(path.join(target, 'notes', `after-${path.dirname(file)}.md`), anonymous(readFileSync(path.join(artifacts, file), 'utf8')))
      }
      const pictures = files.filter((file) => file.endsWith('.png'))
      for (const file of pictures) cpSync(path.join(artifacts, file), path.join(target, 'pictures', file))
      form.work[group][label] = { ...Object.fromEntries(partsOf(task).map((part) => [part, blank(part)])), own: own.map(() => null) }
    })
  }
  mkdirSync(path.join(folder, 'review'), { recursive: true })
  writeFileSync(path.join(folder, 'review/review.json'), `${JSON.stringify(form, null, 2)}\n`)
  results.review = { labels }
  writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
}

// Returns the points for each run: { [id]: { code: 0–8 or null, visual: 0–8 or null, own: 0–2 each } }.
// Long tasks also have 0–8 points each for architecture and for handoff.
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
      const { code, visual, architecture, handoff, own } = form.work[group][label]
      const place = `${group}.${label}`
      points[id] = { code: code ? add(code, `${place}.code`) : null, visual: visual ? add(visual, `${place}.visual`) : null, ...(architecture ? { architecture: add(architecture, `${place}.architecture`), handoff: add(handoff, `${place}.handoff`) } : {}), own: own.length ? add(own, `${place}.own`) : 0, ownMost: own.length * 2 }
    }
  }
  for (const key of ['helped', 'gotInTheWay']) if (!form.feedback[key]?.trim()) problems.push(`feedback.${key}`)
  if (typeof form.isProjectContributor !== 'boolean') problems.push('isProjectContributor')
  if (problems.length) throw new Error(`review.json isn't complete. Fill in:\n    ${problems.join('\n    ')}`)
  return { points, feedback: form.feedback, isProjectContributor: form.isProjectContributor }
}
