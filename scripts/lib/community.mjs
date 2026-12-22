// Checks results that contributors send in. The format is in community-benchmarks/schema.json.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { PRIVATE, PRIVATE_IN_RESULTS } from './private.mjs'

const FOLDER = 'community-benchmarks'
const NAME = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/
const LARGEST_PATCH = 400_000

export function checkCommunity(root) {
  const base = path.join(root, FOLDER)
  if (!existsSync(base)) return []
  const problems = []
  const submissions = new Set()
  for (const entry of readdirSync(base, { withFileTypes: true, recursive: true })) {
    const file = path.relative(base, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, '/')
    if (/(^|\/)(\.DS_Store|\.gitkeep)$/.test(file) || ['README.md', 'schema.json', 'verified.json', 'results', 'topics'].includes(file) || file.startsWith('topics/')) continue
    const [, submission, inside = ''] = /^results\/([^/]+)(?:\/(.+))?$/.exec(file) ?? []
    if (submission && (inside === '' ? entry.isDirectory() : inside === 'work' ? entry.isDirectory() : entry.isFile() && /^(result\.json|work\/[a-z-]+\.patch)$/.test(inside))) submissions.add(submission)
    else problems.push({ file: `${FOLDER}/${file}`, message: "isn't allowed here. Send only the folder that benchmark/community.mjs wrote" })
  }
  for (const submission of submissions) problems.push(...checkSubmission(root, path.join(base, 'results', submission)))

  const verified = path.join(base, 'verified.json')
  for (const [name, hash] of Object.entries(existsSync(verified) ? JSON.parse(readFileSync(verified, 'utf8')) : {})) {
    if (!submissions.has(name)) problems.push({ file: `${FOLDER}/verified.json`, message: `there is no result called ${name}` })
    else if (hashResult(path.join(base, 'results', name)) !== hash) problems.push({ file: `${FOLDER}/verified.json`, message: `${name} has changed since it was verified` })
  }
  return problems
}

export function checkSubmission(root, folder, today = new Date()) {
  const name = path.basename(folder)
  const problems = []
  const report = (file, message) => problems.push({ file: `${path.relative(root, folder).replaceAll(path.sep, '/')}/${file}`, message })
  const main = (message) => report('result.json', message)

  if (!existsSync(path.join(folder, 'result.json'))) {
    main('is missing')
    return problems
  }
  const text = readFileSync(path.join(folder, 'result.json'), 'utf8')
  findPrivate(text, PRIVATE_IN_RESULTS, main)
  let result
  try {
    result = JSON.parse(text)
  } catch (error) {
    main(`isn't valid JSON: ${error.message}`)
    return problems
  }
  const read = (relative) => JSON.parse(readFileSync(path.join(root, relative), 'utf8'))
  const mistakes = matchSchema(result, read(`${FOLDER}/schema.json`))
  mistakes.forEach(main)
  if (mistakes.length) return problems

  // What a schema can't express.
  if (!NAME.test(name) || !name.startsWith(result.date)) main(`name the folder ${result.date}-<short-name>, in lowercase`)
  const day = new Date(`${result.date}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== result.date) main('date: no such day')
  else if (day - today > 24 * 60 * 60 * 1000) main('date: is in the future')
  const models = read('benchmark/plan.json').models.map(({ id }) => id)
  if (!models.includes(result.model)) main(`model: use one of ${models.join(', ')}`)

  const topics = readdirSync(path.join(root, FOLDER, 'topics'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  if (new Set(result.topics.map(({ topic }) => topic)).size !== result.topics.length) main('topics: each topic can be there only once')
  const patches = new Set()
  result.topics.forEach(({ topic, order, runs }, index) => {
    if (!topics.includes(topic)) main(`topics[${index}].topic: use one of ${topics.join(', ')}`)
    if ([...order].sort().join() !== Object.keys(runs).sort().join()) main(`topics[${index}].order: must name each condition once`)
    for (const [arm, run] of Object.entries(runs)) {
      const place = `topics[${index}].runs.${arm}`
      patches.add(`${topic}-${arm}.patch`)
      for (const key of ['checks', 'skillChecks']) if (run[key].passed > run[key].total) main(`${place}.${key}: more passed than there are`)
      if (run.outcome !== 'completed' && run.score !== 0) main(`${place}.score: must be 0, because the session didn't finish`)
      const has = (plugin) => run.skillsLoaded.some((skill) => skill.startsWith(`${plugin}:`))
      if (['baseline', 'third-party'].includes(arm) && has('workflow-lab')) main(`${place}.skillsLoaded: this condition has no Workflow Lab`)
      if (['baseline', 'toolkit'].includes(arm) && Object.keys(result.thirdParty).some(has)) main(`${place}.skillsLoaded: this condition has no third-party skills`)
    }
  })

  const work = path.join(folder, 'work')
  const sent = existsSync(work) ? readdirSync(work).filter((file) => file !== '.DS_Store') : []
  for (const file of patches) if (!sent.includes(file)) report(`work/${file}`, 'is missing')
  for (const file of sent) {
    if (!patches.has(file)) report(`work/${file}`, "doesn't belong to any session of this result")
    if (statSync(path.join(work, file)).size > LARGEST_PATCH) report(`work/${file}`, `is larger than ${LARGEST_PATCH / 1000} KB`)
    findPrivate(readFileSync(path.join(work, file), 'utf8'), PRIVATE, (message) => report(`work/${file}`, message))
  }
  return problems
}

function findPrivate(text, patterns, report) {
  const lines = text.split('\n')
  for (const [pattern, label] of patterns) {
    const line = lines.findIndex((entry) => pattern.test(entry))
    if (line >= 0) report(`line ${line + 1} contains ${label}`)
  }
}

// Identifies a result together with the work it belongs to.
export function hashResult(folder) {
  const hash = createHash('sha256')
  const work = readdirSync(path.join(folder, 'work')).filter((file) => file.endsWith('.patch')).sort()
  for (const file of ['result.json', ...work.map((name) => `work/${name}`)]) hash.update(`${file}\0`).update(readFileSync(path.join(folder, file), 'utf8').replaceAll('\r\n', '\n')).update('\0')
  return hash.digest('hex')
}

const NOTES = ['$schema', '$defs', 'title', 'description']
const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value)

// Supports only the parts of JSON Schema that schema.json uses, and refuses others, so
// that a new rule in the schema can't be ignored without anyone noticing.
export function matchSchema(value, schema, root = schema, place = '') {
  const problems = []
  const report = (message) => problems.push(`${place || 'the file'}: ${message}`)
  const inside = (key) => (typeof key === 'number' ? `${place}[${key}]` : place ? `${place}.${key}` : key)
  const type = typeOf(value)

  const rules = {
    $ref: (target) => problems.push(...matchSchema(value, root.$defs[target.replace('#/$defs/', '')], root, place)),
    type: (types) => [types].flat().includes(type) || (type === 'integer' && [types].flat().includes('number')) || report(value === null || value === '' ? 'fill this in' : `must be ${[types].flat().join(' or ')}`),
    enum: (allowed) => allowed.includes(value) || report(`${value === '' || value === null ? 'fill this in with' : 'must be'} ${allowed.join(', ')}`),
    pattern: (pattern) => type !== 'string' || new RegExp(pattern).test(value) || report(value ? `doesn't have the right form${schema.description ? `. ${schema.description}` : ''}` : 'fill this in'),
    minLength: (length) => type !== 'string' || value.length >= length || report('fill this in'),
    maxLength: (length) => type !== 'string' || value.length <= length || report(`is longer than ${length} characters`),
    maximum: (most) => typeof value !== 'number' || value <= most || report(`must be at most ${most}`),
    minimum: (least) => typeof value !== 'number' || value >= least || report(`must be at least ${least}`),
    minItems: (count) => type !== 'array' || value.length >= count || report(`needs at least ${count}`),
    maxItems: (count) => type !== 'array' || value.length <= count || report(`has more than ${count}`),
    items: (rule) => type === 'array' && value.forEach((item, index) => problems.push(...matchSchema(item, rule, root, inside(index)))),
    required: (keys) => type === 'object' && keys.filter((key) => !(key in value)).forEach((key) => problems.push(`${inside(key)}: is missing`)),
    properties: (known) => type === 'object' && Object.keys(known).filter((key) => key in value).forEach((key) => problems.push(...matchSchema(value[key], known[key], root, inside(key)))),
    additionalProperties: () => type === 'object' && Object.keys(value).filter((key) => !(key in schema.properties)).forEach((key) => problems.push(`${inside(key)}: isn't part of the format`)),
  }
  for (const [rule, setting] of Object.entries(schema)) {
    if (NOTES.includes(rule)) continue
    if (!(rule in rules) || (rule === 'additionalProperties' && setting !== false)) throw new Error(`the schema uses "${rule}", which scripts/lib/community.mjs doesn't support`)
    rules[rule](setting)
  }
  return problems
}
