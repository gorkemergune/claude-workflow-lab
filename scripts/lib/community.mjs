// Checks results that contributors send in. The format is in community-benchmarks/schema.json.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { PRIVATE_IN_RESULTS } from './private.mjs'

const FOLDER = 'community-benchmarks'
const FILE_NAME = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.json$/

export function checkCommunity(root) {
  const base = path.join(root, FOLDER)
  if (!existsSync(base)) return []
  const problems = []
  for (const entry of readdirSync(base, { withFileTypes: true, recursive: true })) {
    const file = path.relative(base, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, '/')
    if (['results', 'results/.gitkeep', '.DS_Store', 'README.md', 'schema.json', 'template.json'].includes(file)) continue
    if (entry.isFile() && /^results\/[^/]+\.json$/.test(file)) problems.push(...checkResult(root, path.join(base, file)))
    else problems.push({ file: `${FOLDER}/${file}`, message: "isn't allowed here. Send only one JSON file for the results folder" })
  }
  return problems
}

export function checkResult(root, file, today = new Date()) {
  const name = path.basename(file)
  const shown = path.relative(root, file).replaceAll(path.sep, '/')
  const problems = []
  const report = (message) => problems.push({ file: shown, message })

  const text = readFileSync(file, 'utf8')
  for (const [pattern, label] of PRIVATE_IN_RESULTS) {
    const line = text.split('\n').findIndex((entry) => pattern.test(entry))
    if (line >= 0) report(`line ${line + 1} contains ${label}`)
  }

  let result
  try {
    result = JSON.parse(text)
  } catch (error) {
    report(`isn't valid JSON: ${error.message}`)
    return problems
  }
  const read = (relative) => JSON.parse(readFileSync(path.join(root, relative), 'utf8'))
  const mistakes = matchSchema(result, read(`${FOLDER}/schema.json`))
  mistakes.forEach(report)
  if (mistakes.length) return problems

  // What a schema can't express.
  if (!FILE_NAME.test(name) || !name.startsWith(result.date)) report(`name the file ${result.date}-<short-name>.json, in lowercase`)
  const day = new Date(`${result.date}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== result.date) report('date: no such day')
  else if (day - today > 24 * 60 * 60 * 1000) report('date: is in the future')

  const models = read('benchmark/plan.json').models.map(({ id }) => id)
  if (!models.includes(result.model)) report(`model: use one of ${models.join(', ')}`)

  const skills = readdirSync(path.join(root, 'plugins/workflow-lab/skills'))
  result.projects.forEach(({ tasks }, p) =>
    tasks.forEach((task, t) => {
      const place = `projects[${p}].tasks[${t}]`
      if (![...skills, 'none'].includes(task.expectedSkill)) report(`${place}.expectedSkill: use one of ${[...skills, 'none'].join(', ')}`)
      const unknown = task.toolkit.skillsLoaded.filter((skill) => !skills.includes(skill))
      if (unknown.length) report(`${place}.toolkit.skillsLoaded: ${unknown.join(', ')} isn't a skill of this toolkit`)
    }),
  )
  return problems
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
    type: (types) => [types].flat().includes(type) || report(value === null || value === '' ? 'fill this in' : `must be ${[types].flat().join(' or ')}`),
    enum: (allowed) => allowed.includes(value) || report(`${value === '' || value === null ? 'fill this in with' : 'must be'} ${allowed.join(', ')}`),
    pattern: (pattern) => type !== 'string' || new RegExp(pattern).test(value) || report(value ? `doesn't have the right form${schema.description ? `. ${schema.description}` : ''}` : 'fill this in'),
    minLength: (length) => type !== 'string' || value.length >= length || report('fill this in'),
    maxLength: (length) => type !== 'string' || value.length <= length || report(`is longer than ${length} characters`),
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
