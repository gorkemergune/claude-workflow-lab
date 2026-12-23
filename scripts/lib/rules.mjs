// Repository rules. Each rule takes the repository root and returns a list of
// { file, message } problems. None of them runs Claude Code or uses the network.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { skillVersion } from '../../benchmark/lib/conditions.mjs'
import { checkCommunity } from './community.mjs'
import { parseFrontmatter } from './frontmatter.mjs'
import * as limits from './limits.mjs'
import { PRIVATE } from './private.mjs'
import { checkResults } from './results.mjs'

const SKIPPED_FOLDERS = new Set(['.git', 'node_modules', '.runs', '.cache'])
const TEXT_FILE = /\.(md|json|mjs|js|ts|yml|yaml|txt|html|css)$/

export function checkRepository(root) {
  return [
    ...checkMarketplace(root),
    ...checkPlugins(root),
    ...checkSkillVersions(root),
    ...checkLoadingTest(root),
    ...checkLinks(root),
    ...checkPrivateData(root),
    ...checkDependencies(root),
    ...checkWorkflows(root),
    ...checkBenchmarkPlan(root),
    ...checkThirdParty(root),
    ...checkTasks(root),
    ...checkLoadingPrompts(root),
    ...checkCommunity(root),
    ...checkResults(root),
  ]
}

export function checkMarketplace(root) {
  const file = '.claude-plugin/marketplace.json'
  const { data, problems } = readJson(root, file)
  if (!data) return problems

  const listed = Array.isArray(data.plugins) ? data.plugins : []
  for (const entry of listed) {
    const manifest = readJson(root, `plugins/${entry.name}/.claude-plugin/plugin.json`).data
    if (entry.source !== `./plugins/${entry.name}` || !manifest) {
      problems.push({ file, message: `"${entry.name}" must point to ./plugins/${entry.name}, which must exist` })
    }
    if ('version' in entry) {
      problems.push({ file, message: `remove "version" from "${entry.name}"; plugin.json holds the version` })
    }
  }
  for (const name of folders(root, 'plugins')) {
    if (!listed.some((entry) => entry.name === name)) {
      problems.push({ file, message: `plugins/${name} isn't listed` })
    }
  }
  return problems
}

export function checkPlugins(root) {
  return folders(root, 'plugins').flatMap((name) => [...checkManifest(root, name), ...checkContents(root, name)])
}

function checkManifest(root, name) {
  const file = `plugins/${name}/.claude-plugin/plugin.json`
  const { data, problems } = readJson(root, file)
  if (!data) return problems
  const report = (message) => problems.push({ file, message })

  if (data.name !== name) report(`"name" must match the folder name, ${name}`)
  if (limits.RESERVED_PLUGIN_PREFIXES.some((prefix) => name.startsWith(prefix))) {
    report(`Claude Code rejects plugin names that start like "${name}"`)
  }
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(data.version ?? '')) report('"version" must look like 1.2.3')
  if (data.license !== 'Apache-2.0') report('"license" must be Apache-2.0')
  if (!data.engines?.['claude-code']) report('"engines" must state the supported Claude Code versions')
  for (const key of Object.keys(data)) {
    if (!limits.MANIFEST_KEYS.includes(key)) report(`"${key}" isn't allowed; the plugin may contain only skills`)
  }
  return problems
}

// The plugin may contain only Markdown, so it can't run code or change settings.
function checkContents(root, name) {
  const base = `plugins/${name}`
  const problems = []
  for (const entry of readdirSync(path.join(root, base))) {
    if (entry !== '.DS_Store' && !limits.PLUGIN_ENTRIES.includes(entry)) {
      problems.push({ file: `${base}/${entry}`, message: "isn't allowed in a plugin that may contain only skills" })
    }
  }
  if (!existsSync(path.join(root, base, 'README.md'))) problems.push({ file: base, message: 'needs a README.md' })

  let discoveryTokens = 0
  for (const skill of folders(root, `${base}/skills`)) {
    const result = checkSkill(root, `${base}/skills/${skill}`, skill)
    problems.push(...result.problems)
    discoveryTokens += result.discoveryTokens
  }
  if (discoveryTokens > limits.DISCOVERY_TOKENS) {
    problems.push({
      file: `${base}/skills`,
      message: `names and descriptions use about ${discoveryTokens} tokens in every session; the limit is ${limits.DISCOVERY_TOKENS}`,
    })
  }
  return problems
}

export function checkSkill(root, folder, name) {
  const file = `${folder}/SKILL.md`
  const problems = []
  const report = (message) => problems.push({ file, message })

  for (const { file: found, isRegular } of walk(root, folder)) {
    if (!isRegular || !found.endsWith('.md')) problems.push({ file: found, message: 'skills may contain only Markdown files' })
  }
  if (!existsSync(path.join(root, file))) return { problems: [...problems, { file, message: 'is missing' }], discoveryTokens: 0 }

  let data, body
  try {
    ;({ data, body } = parseFrontmatter(readFileSync(path.join(root, file), 'utf8')))
  } catch (error) {
    report(error.message)
    return { problems, discoveryTokens: 0 }
  }

  if (data.name !== name) report(`"name" must match the folder name, ${name}`)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) report('use lowercase words joined by hyphens as the name')
  if (limits.BUILT_IN_NAMES.has(name)) report(`"${name}" is the name of a built-in command`)
  if (typeof data.description !== 'string') report('needs a "description"')
  else if (data.description.length > 1024) report('"description" is over 1,024 characters')
  if (!body.trim()) report('has no instructions')

  for (const key of Object.keys(data)) {
    if (!limits.SKILL_KEYS.includes(key)) report(`"${key}" isn't allowed in frontmatter`)
  }
  const tokens = limits.estimateTokens(body)
  if (tokens > limits.ACTIVATION_TOKENS) report(`body is about ${tokens} tokens; the limit is ${limits.ACTIVATION_TOKENS}`)
  const lines = body.trimEnd().split('\n').length
  if (lines > limits.BODY_LINES) report(`body has ${lines} lines; the limit is ${limits.BODY_LINES}`)
  if (/(^|\s)!`|^```!/m.test(body)) report('must not run commands while it loads')

  for (const { file: found } of walk(root, folder)) {
    if (!found.endsWith('.md')) continue
    if (/claude-(opus|sonnet|haiku|fable)|\b(opus|sonnet|haiku|fable)\s*\d/i.test(readFileSync(path.join(root, found), 'utf8'))) {
      problems.push({ file: found, message: 'names a model; skills must work with any model' })
    }
  }

  const startedByUser = data['disable-model-invocation'] === true
  return { problems, discoveryTokens: startedByUser ? 0 : limits.estimateTokens(`${name}: ${data.description ?? ''}`) }
}

// Published results belong to exact skills. Changes to them are developed as a release
// candidate outside the plugin, which holds only the skills that differ.
export function checkSkillVersions(root) {
  const file = 'benchmark/skill-versions.json'
  const { data, problems } = readJson(root, file)
  if (!data || !readJson(root, `plugins/${data.plugin}/.claude-plugin/plugin.json`).data) return problems
  const { version, changed } = skillVersion(root)
  for (const name of changed) {
    problems.push({ file: `plugins/${data.plugin}/skills/${name}`, message: `differs from version ${version}, which has published results. Put changes in skill-candidates/, or give the plugin a new version` })
  }

  const own = `plugins/${data.plugin}/skills`
  for (const candidate of folders(root, 'skill-candidates')) {
    const base = `skill-candidates/${candidate}`
    const skills = folders(root, `${base}/skills`)
    if (!/^\d+\.\d+\.\d+-rc\.\d+$/.test(candidate)) problems.push({ file: base, message: 'needs a name like 1.2.3-rc.1' })
    if (!existsSync(path.join(root, base, 'README.md'))) problems.push({ file: base, message: 'needs a README.md' })
    let tokens = 0
    for (const name of new Set([...folders(root, own), ...skills])) {
      const isNew = skills.includes(name)
      const result = checkSkill(root, `${isNew ? base : 'plugins/' + data.plugin}/skills/${name}`, name)
      if (isNew) problems.push(...result.problems)
      tokens += result.discoveryTokens
    }
    if (skills.length && tokens > limits.DISCOVERY_TOKENS) problems.push({ file: `${base}/skills`, message: `together with the other skills, names and descriptions use about ${tokens} tokens; the limit is ${limits.DISCOVERY_TOKENS}` })
  }
  return problems
}

// The loading test can say something about a description only if nobody tuned it with these
// requests, so they must not be among the practice prompts.
export function checkLoadingTest(root) {
  const file = 'benchmark/loading-test.json'
  const { data, problems } = readJson(root, file)
  if (!data) return problems
  const report = (message) => problems.push({ file, message })
  const { data: practice } = readJson(root, 'benchmark/loading-prompts.json')
  const known = new Set(Object.values(practice?.skills ?? {}).flatMap(({ load = [], skip = [] }) => [...load, ...skip]))
  if (!folders(root, 'skill-candidates').includes(data.candidate)) report(`has the candidate ${data.candidate}, which doesn't exist`)
  if (typeof data.approvedToRun !== 'boolean') report('needs "approvedToRun"')
  const skills = folders(root, 'plugins').flatMap((plugin) => folders(root, `plugins/${plugin}/skills`))
  for (const [name, { skill, expect, prompt }] of Object.entries(data.cases)) {
    if (!skills.includes(skill) || !['load', 'skip'].includes(expect) || !prompt) report(`${name} needs a "skill", a "prompt", and "expect" with load or skip`)
    else if (prompt.toLowerCase().includes(skill)) report(`${name} names the skill`)
    if (known.has(prompt)) report(`${name} is a practice prompt`)
  }
  return problems
}

export function checkLinks(root) {
  const problems = []
  for (const { file } of walk(root)) {
    if (!file.endsWith('.md')) continue
    const prose = withoutCode(readFileSync(path.join(root, file), 'utf8'))
    for (const [, link] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(link)) continue
      const [target, anchor] = link.split('#')
      const full = target ? path.join(root, path.dirname(file), decodeURIComponent(target)) : path.join(root, file)
      if (!existsSync(full)) problems.push({ file, message: `broken link: ${link}` })
      else if (anchor && !(statSync(full).isFile() && anchors(readFileSync(full, 'utf8')).has(anchor))) {
        problems.push({ file, message: `broken link: ${link} has no such heading` })
      }
    }
  }
  return problems
}

export function checkPrivateData(root) {
  const problems = []
  for (const { file } of walk(root)) {
    if (!TEXT_FILE.test(file) || file.startsWith('community-benchmarks/results/')) continue // checkCommunity is stricter
    readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .forEach((line, index) => {
        for (const [pattern, label] of PRIVATE) {
          if (pattern.test(line)) problems.push({ file: `${file}:${index + 1}`, message: `contains ${label}` })
        }
      })
  }
  return problems
}

export function checkDependencies(root) {
  const file = 'package.json'
  const { data, problems } = readJson(root, file)
  for (const key of Object.keys(data ?? {})) {
    if (/dependencies$/i.test(key)) problems.push({ file, message: `"${key}" isn't allowed; use only what Node.js includes` })
  }
  for (const { file: script } of walk(root)) {
    if (!/\.m?js$/.test(script) || /\/workspace\/|\/hidden\/(solution|wrong)\//.test(script)) continue
    const source = readFileSync(path.join(root, script), 'utf8')
    for (const [, name] of source.matchAll(/^\s*(?:import\b[^'"]*?from|export\b[^'"=]*?from|import)\s*['"]([^'"]+)['"]/gm)) {
      if (!name.startsWith('node:') && !name.startsWith('.')) {
        problems.push({ file: script, message: `imports "${name}"; use only what Node.js includes` })
      }
    }
  }
  return problems
}

// CI must not be able to spend money or reach credentials.
export function checkWorkflows(root) {
  const banned = [
    [/\bclaude\s+(?:.*\s)?(?:-p|--print)\b/, 'calls a model'],
    [/\bplugin\s+eval\b/, 'calls a model'],
    [/--paid\b/, 'calls a model'],
    [/ANTHROPIC_API_KEY|CLAUDE_CODE_OAUTH_TOKEN|\bsecrets\./, 'uses credentials'],
    [/pull_request_target/, 'runs with write access on code from a fork'],
  ]
  const problems = []
  for (const { file } of walk(root, '.github/workflows')) {
    readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .forEach((line, index) => {
        const report = (message) => problems.push({ file: `${file}:${index + 1}`, message })
        for (const [pattern, message] of banned) if (pattern.test(line)) report(message)
        const action = /\buses:\s*(\S+)/.exec(line)?.[1]
        if (action && !action.startsWith('./') && !/@[0-9a-f]{40}$/.test(action)) report(`pin ${action} to a full commit hash`)
      })
  }
  return problems
}

export function checkBenchmarkPlan(root) {
  const file = 'benchmark/plan.json'
  const { data: plan, problems } = readJson(root, file)
  if (!plan) return problems
  const expect = (isTrue, message) => isTrue || problems.push({ file, message })

  try {
    const { models, arms, pilot, followUp, full, crossModel, longHorizon } = plan
    const ids = models.map((model) => model.id)
    expect(new Set(ids).size === ids.length, 'lists a model twice')
    for (const family of plan.excludedFamilies) {
      expect(!ids.some((id) => id.includes(family)), `includes a model from the excluded ${family} family`)
    }
    for (const side of [crossModel.candidate, crossModel.reference]) {
      expect(ids.includes(side.model) && arms.includes(side.arm), 'compares a model or arm that is never run')
    }
    expect(pilot.skills.every((skill) => full.skills.includes(skill)), 'has a pilot skill that the full plan lacks')

    const pilotRuns = ids.length * arms.length * pilot.skills.length * pilot.tasksPerSkill * pilot.trials
    expect(pilot.runs === pilotRuns, `pilot.runs should be ${pilotRuns}`)
    const tasks = pilot.tasks.map((id) => ({ id, ...readJson(root, `benchmark/tasks/${id}/task.json`).data }))
    for (const skill of pilot.skills) {
      expect(tasks.filter((task) => task.skill === skill).length === pilot.tasksPerSkill, `needs ${pilot.tasksPerSkill} pilot task(s) for ${skill}`)
    }
    expect(tasks.length === pilot.skills.length * pilot.tasksPerSkill, 'has a pilot task for a skill that the pilot lacks')
    for (const { id } of tasks) {
      expect(id in pilot.estimate.tasks, `has no estimate for ${id}`)
    }
    expect(models.every(({ price }) => ['cacheWrite', 'cacheRead', 'output'].every((key) => price?.[key] > 0)), 'needs a price for every model')

    // The follow-up has harder tasks. Some of them fit no skill, to show unnecessary activation.
    const chosen = [...followUp.tasks, ...followUp.controls]
    expect(followUp.models.every((id) => ids.includes(id)), 'has a follow-up model that is not in the list of models')
    const followUpRuns = followUp.models.length * arms.length * chosen.length
    expect(followUp.runs === followUpRuns, `followUp.runs should be ${followUpRuns}`)
    const skillOf = (id) => readJson(root, `benchmark/tasks/${id}/task.json`).data?.skill
    for (const id of followUp.tasks) expect(full.skills.includes(skillOf(id)), `needs a skill for the follow-up task ${id}`)
    for (const id of followUp.controls) expect(skillOf(id) === null, `has the control ${id}, which needs "skill": null`)
    expect(followUp.controls.length >= 2, 'needs at least 2 follow-up tasks that fit no skill')
    for (const id of chosen) expect(id in followUp.estimate.tasks, `has no estimate for ${id}`)
    const everywhere = [...pilot.tasks, ...chosen]
    expect([...everywhere].sort().join() === folders(root, 'benchmark/tasks').sort().join(), 'should use every folder in benchmark/tasks exactly once')

    const long = folders(root, 'benchmark/long-horizon')
    const phases = longHorizon.phases.map(({ task }) => task)
    expect([...phases].sort().join() === long.sort().join(), 'longHorizon.phases should name every folder in benchmark/long-horizon')
    expect(longHorizon.phases.every(({ approvedToRun }) => typeof approvedToRun === 'boolean'), 'needs "approvedToRun" for every long-horizon phase')
    expect(longHorizon.arms.includes('baseline'), 'longHorizon.arms needs the baseline')
    expect(Object.hasOwn(readJson(root, 'benchmark/skill-versions.json').data?.evaluated ?? {}, longHorizon.skillVersion), 'longHorizon.skillVersion should be an evaluated version')
    expect(longHorizon.models.every((id) => ids.includes(id)), 'has a long-horizon model that is not in the list of models')
    const longRuns = phases.length * longHorizon.models.length * longHorizon.arms.length
    expect(longHorizon.runs === longRuns, `longHorizon.runs should be ${longRuns}`)
    for (const id of phases) {
      const { stages = [] } = readJson(root, `benchmark/long-horizon/${id}/task.json`).data ?? {}
      expect(longHorizon.estimate.sizes[id]?.length === stages.length, `needs an estimate for every stage of ${id}`)
    }

    // Compatibility tasks run only with the toolkit, because they test the skills.
    const paired = full.skills.length * full.tasksPerSkill * full.trials + full.unrelated.tasks * full.unrelated.trials
    const runs = paired * arms.length + full.compatibility.projects * full.compatibility.trials
    expect(full.runsPerModel === runs, `full.runsPerModel should be ${runs}`)
    const loading = full.skills.length * full.loading.promptsPerSkill * full.loading.trials
    expect(full.loadingRunsPerModel === loading, `full.loadingRunsPerModel should be ${loading}`)
  } catch (error) {
    problems.push({ file, message: `is incomplete: ${error.message}` })
  }
  return problems
}

// Skills of other authors need a fixed version, and a page that says exactly which.
export function checkThirdParty(root) {
  const file = 'benchmark/third-party.json'
  const { data, problems } = readJson(root, file)
  if (!data) return problems
  const page = 'docs/THIRD_PARTY.md'
  const text = existsSync(path.join(root, page)) ? readFileSync(path.join(root, page), 'utf8') : ''
  for (const [name, source] of Object.entries(data)) {
    const { repository, version, commit, date, license, licenseFile, skills } = source
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repository ?? '') || !/^[0-9a-f]{40}$/.test(commit ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !license || !licenseFile || version === undefined) {
      problems.push({ file, message: `${name} needs a "repository", "version", full "commit", "date", "license", and "licenseFile"` })
      continue
    }
    for (const [skill, hash] of Object.entries(skills)) {
      if (!/^[0-9a-f]{64}$/.test(hash)) problems.push({ file, message: `${name}:${skill} needs the hash of its files` })
      if (!text.includes(`[\`${name}:${skill}\`](${repository}/tree/${commit}/skills/${skill})`)) problems.push({ file: page, message: `doesn't link ${name}:${skill} at its fixed commit` })
    }
    for (const fact of [commit, version, date, license].filter(Boolean)) if (!text.includes(fact)) problems.push({ file: page, message: `doesn't state ${fact} for ${name}` })
  }
  return problems
}

// The tasks of all three tracks.
export function checkTasks(root) {
  const track = (folder) => folders(root, folder).map((id) => `${folder}/${id}`)
  return [...track('benchmark/tasks'), ...track('benchmark/long-horizon'), ...track('community-benchmarks/topics')].flatMap((folder) => checkTask(root, folder))
}

export function checkTask(root, folder) {
  const { data: task, problems } = readJson(root, `${folder}/task.json`)
  if (!task) return problems
  const report = (file, message) => problems.push({ file: `${folder}/${file}`, message })
  const isTopic = folder.startsWith('community-benchmarks/')

  const prompts = task.stages ? task.stages.map(({ id }) => `stages/${id}.md`) : ['prompt.md']
  const solutions = task.stages ? task.stages.map(({ id }) => `hidden/solution/${id}.patch`) : ['hidden/solution']
  for (const file of [...prompts, 'workspace/README.md', 'hidden/grade.mjs', ...solutions, ...(isTopic ? ['README.md'] : [])]) {
    if (!existsSync(path.join(root, folder, file))) report(file, 'is missing')
  }
  if (!(task.stages ?? [task]).every(({ timeoutMinutes, maxUsd }) => timeoutMinutes > 0 && maxUsd > 0)) report('task.json', 'needs "timeoutMinutes" and "maxUsd"')
  if (task.stages && task.stages[0].session !== 'new') report('task.json', 'the first stage has to start a new session')
  if (isTopic && !(task.category && task.title && Array.isArray(task.review))) report('task.json', 'needs "category", "title", and "review"')
  for (const file of task.protected ?? []) {
    if (!existsSync(path.join(root, folder, 'workspace', file))) report('task.json', `protects ${file}, which doesn't exist`)
  }
  for (const skill of [task.skill, ...(task.fittingSkills ?? [])].filter(Boolean)) {
    if (!folders(root, 'plugins').some((plugin) => folders(root, `plugins/${plugin}/skills`).includes(skill))) report('task.json', `names ${skill}, which isn't one of our skills`)
  }
  const { data: sources } = readJson(root, 'benchmark/third-party.json')
  for (const full of task.thirdParty ?? []) {
    const [source, skill] = full.split(':')
    if (!Object.hasOwn(sources?.[source]?.skills ?? {}, skill)) report('task.json', `names ${full}, which benchmark/third-party.json doesn't list`)
  }
  // The request must not give away which skill is tested, or that this is a test.
  const names = [task.skill, ...(task.fittingSkills ?? []), ...(task.thirdParty ?? []).map((full) => full.split(':')[1])].filter(Boolean)
  const visible = walk(root, folder).filter(({ file }) => prompts.some((prompt) => file === `${folder}/${prompt}`) || file.startsWith(`${folder}/workspace/`) || file.startsWith(`${folder}/uncommitted/`))
  for (const { file } of visible) {
    const content = readFileSync(path.join(root, file), 'utf8')
    if (/workflow-lab|\bskills?\b|benchmark/i.test(content) || names.some((name) => content.includes(name))) {
      problems.push({ file, message: 'mentions the skill or the benchmark, which Claude could read' })
    }
  }
  return problems
}

// Every skill that Claude can start needs requests that should load it and similar
// ones that shouldn't.
export function checkLoadingPrompts(root) {
  const file = 'benchmark/loading-prompts.json'
  const { data, problems } = readJson(root, file)
  if (!data) return problems
  const report = (message) => problems.push({ file, message })

  const automatic = folders(root, 'plugins').flatMap((plugin) =>
    folders(root, `plugins/${plugin}/skills`).filter((skill) => isAutomatic(root, `plugins/${plugin}/skills/${skill}/SKILL.md`)),
  )
  for (const skill of automatic) {
    const { load = [], skip = [] } = data.skills?.[skill] ?? {}
    if (load.length < 5 || skip.length < 5) report(`needs at least 5 "load" and 5 "skip" prompts for ${skill}`)
    for (const prompt of [...load, ...skip]) {
      if (prompt.toLowerCase().includes(skill)) report(`names the skill in a prompt: ${prompt}`)
    }
  }
  for (const skill of Object.keys(data.skills ?? {})) {
    if (!automatic.includes(skill)) report(`has prompts for ${skill}, which Claude can't start`)
  }
  return problems
}

// Skills with unreadable frontmatter are reported by checkSkill.
function isAutomatic(root, file) {
  try {
    return parseFrontmatter(readFileSync(path.join(root, file), 'utf8')).data['disable-model-invocation'] !== true
  } catch {
    return true
  }
}

function readJson(root, file) {
  try {
    return { data: JSON.parse(readFileSync(path.join(root, file), 'utf8')), problems: [] }
  } catch (error) {
    const message = error.code === 'ENOENT' ? 'is missing' : `isn't valid JSON: ${error.message}`
    return { data: null, problems: [{ file, message }] }
  }
}

function folders(root, relative) {
  const full = path.join(root, relative)
  if (!existsSync(full)) return []
  return readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
}

function walk(root, relative = '') {
  const full = path.join(root, relative)
  if (!existsSync(full)) return []
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    const file = relative ? `${relative}/${entry.name}` : entry.name
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : walk(root, file)
    return entry.name === '.DS_Store' ? [] : [{ file, isRegular: entry.isFile() }]
  })
}

const withoutFences = (text) => text.replaceAll('\r\n', '\n').replace(/^(`{3,})[^\n]*\n[\s\S]*?^\1`*$/gm, '')
const withoutCode = (text) => withoutFences(text).replace(/`[^`\n]*`/g, '')

// Follows how GitHub turns headings into link targets.
function anchors(markdown) {
  const seen = new Map()
  const result = new Set()
  for (const [, heading] of withoutFences(markdown).matchAll(/^#{1,6} +(.+?) *$/gm)) {
    const slug = heading
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '')
      .replaceAll(' ', '-')
    const count = seen.get(slug) ?? 0
    seen.set(slug, count + 1)
    result.add(count ? `${slug}-${count}` : slug)
  }
  return result
}
