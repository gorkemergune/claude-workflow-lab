// The four experimental conditions, and the third-party skills that two of them use.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const benchmark = fileURLToPath(new URL('..', import.meta.url))
export const THIRD_PARTY = JSON.parse(readFileSync(path.join(benchmark, 'third-party.json'), 'utf8'))

export const CONDITIONS = {
  baseline: { letter: 'A', name: 'Claude Code', hasToolkit: false, hasThirdParty: false },
  toolkit: { letter: 'B', name: 'With Workflow Lab', hasToolkit: true, hasThirdParty: false },
  'third-party': { letter: 'C', name: 'With third-party skills', hasToolkit: false, hasThirdParty: true },
  combined: { letter: 'D', name: 'With both', hasToolkit: true, hasThirdParty: true },
}
export const PLUGIN_NAMES = ['workflow-lab', ...Object.keys(THIRD_PARTY)]

// The plugins that a condition adds to a session, for example
// { 'workflow-lab': ['root-cause', …], superpowers: ['systematic-debugging'] }.
export function pluginsOf(arm, thirdPartySkills = []) {
  const { hasToolkit, hasThirdParty } = CONDITIONS[arm]
  const plugins = hasToolkit ? { 'workflow-lab': null } : {}
  for (const full of hasThirdParty ? thirdPartySkills : []) {
    const [source, skill] = full.split(':')
    if (!Object.hasOwn(THIRD_PARTY[source]?.skills ?? {}, skill)) throw new Error(`third-party.json doesn't list ${full}`)
    ;(plugins[source] ??= []).push(skill)
  }
  return plugins
}

const cacheOf = (source) => path.join(benchmark, '.cache', `${source}-${THIRD_PARTY[source].commit}`)

// Downloads the pinned commits once. They stay in a folder that Git ignores and that
// no session can read. Nothing in them is run.
export function fetchThirdParty(sources) {
  for (const source of sources) {
    const folder = cacheOf(source)
    if (existsSync(folder)) continue
    const { repository, commit } = THIRD_PARTY[source]
    const partial = `${folder}.partial`
    rmSync(partial, { recursive: true, force: true })
    mkdirSync(partial, { recursive: true })
    const git = (...args) => {
      const run = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', ...args], { cwd: partial, encoding: 'utf8' })
      if (run.status !== 0) throw new Error(`can't download ${repository}: ${run.stderr.trim()}`)
      return run.stdout.trim()
    }
    git('init', '--quiet', '--template=')
    git('fetch', '--quiet', '--depth=1', repository, commit)
    git('-c', 'advice.detachedHead=false', 'checkout', '--quiet', 'FETCH_HEAD')
    if (git('rev-parse', 'HEAD') !== commit) throw new Error(`${repository} answered with another commit`)
    renameSync(partial, folder)
  }
}

// Identifies the content of a skill, so that everyone compares the same text.
export function hashSkill(folder) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, '/'))
  const hash = createHash('sha256')
  for (const file of files.sort()) hash.update(`${file}\0`).update(readFileSync(path.join(folder, file))).update('\0')
  return hash.digest('hex')
}

// The version of our plugin, and the skills whose text isn't the one that was evaluated under
// that number. A version without evaluated runs can still change.
export function skillVersion(root) {
  const read = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'))
  const { plugin, evaluated: all } = read('benchmark/skill-versions.json')
  const folder = path.join(root, 'plugins', plugin, 'skills')
  const { version } = read(`plugins/${plugin}/.claude-plugin/plugin.json`)
  const evaluated = all[version]
  if (!evaluated) return { version, isEvaluated: false, changed: [] }
  const names = new Set([...Object.keys(evaluated.skills), ...readdirSync(folder)])
  return { version, isEvaluated: true, changed: [...names].filter((name) => !existsSync(path.join(folder, name)) || hashSkill(path.join(folder, name)) !== evaluated.skills[name]).sort() }
}

// Builds a plugin that holds only the chosen skills. Hooks, commands, and servers of the
// original are left out, so the skills are the only difference from the baseline.
export function copyThirdParty(source, skills, target) {
  const { commit, license, licenseFile, skills: hashes } = THIRD_PARTY[source]
  for (const skill of skills) {
    const folder = path.join(cacheOf(source), 'skills', skill)
    if (hashSkill(folder) !== hashes[skill]) throw new Error(`${source}:${skill} differs from the version in benchmark/third-party.json. Delete benchmark/.cache and try again`)
    cpSync(folder, path.join(target, 'skills', skill), { recursive: true })
  }
  cpSync(path.join(cacheOf(source), licenseFile), path.join(target, 'LICENSE'))
  mkdirSync(path.join(target, '.claude-plugin'))
  writeFileSync(path.join(target, '.claude-plugin/plugin.json'), JSON.stringify({ name: source, version: `0.0.0-${commit.slice(0, 12)}`, license }, null, 2))
}
