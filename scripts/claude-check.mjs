// Checks the plugin with a real copy of Claude Code: validation, a full install
// and uninstall, and the token cost that Claude Code reports.
//
// Everything runs in a temporary folder with its own configuration. API keys and
// sign-in tokens aren't passed on, so nothing here can call a model or touch your
// own Claude Code settings.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter } from './lib/frontmatter.mjs'
import { DISCOVERY_TOKENS } from './lib/limits.mjs'
import { settingsChanges } from './lib/settings.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const temp = mkdtempSync(path.join(tmpdir(), 'workflow-lab-'))
const config = path.join(temp, 'config')
const project = path.join(temp, 'project')
const problems = []

const env = {
  PATH: process.env.PATH,
  HOME: path.join(temp, 'home'),
  TMPDIR: temp,
  CLAUDE_CONFIG_DIR: config,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
}

function claude(...args) {
  const run = spawnSync('claude', args, { cwd: project, env, encoding: 'utf8', timeout: 60_000 })
  if (run.error) throw new Error(`can't run "claude ${args.join(' ')}": ${run.error.message}`)
  return { isOk: run.status === 0, output: `${run.stdout}${run.stderr}` }
}

function step(name, found) {
  console.log(`${found.length ? 'FAIL' : 'ok  '} ${name}`)
  for (const problem of found) console.error(`     ${problem}`)
  problems.push(...found)
}

const succeeds = (...args) => {
  const { isOk, output } = claude(...args)
  return isOk ? [] : [output.trim()]
}

const readSettings = () => JSON.parse(readFileSync(path.join(config, 'settings.json'), 'utf8'))

// Files that a user might already have, with values an install must not change.
const userSettings = {
  model: 'sonnet',
  effortLevel: 'high',
  permissions: { allow: ['Bash(npm test)'], deny: ['Read(.env)'] },
  env: { EXAMPLE: '1' },
  enabledPlugins: { 'other@example': false },
}
const untouched = {
  [path.join(config, 'CLAUDE.md')]: '# My instructions\n',
  [path.join(project, 'CLAUDE.md')]: '# Project instructions\n',
  [path.join(project, '.claude/settings.json')]: '{ "permissions": { "ask": ["Bash(git push *)"] } }\n',
}

function changedFiles() {
  const changed = Object.entries(untouched)
    .filter(([file, content]) => !existsSync(file) || readFileSync(file, 'utf8') !== content)
    .map(([file]) => `${path.relative(temp, file)} changed`)
  const extra = readdirSync(project, { recursive: true })
    .map((file) => path.join(project, file))
    .filter((file) => file !== path.join(project, '.claude') && !(file in untouched))
    .map((file) => `${path.relative(temp, file)} was created`)
  return [...changed, ...extra]
}

// Claude Code's own total also counts skills that only a user can start, which
// aren't sent to the model, so this adds up the automatic skills only.
function discoveryCost(plugin) {
  const { isOk, output } = claude('plugin', 'details', plugin)
  if (!isOk) return [output.trim()]
  const folder = path.join(root, 'plugins', plugin, 'skills')
  const skills = existsSync(folder) ? readdirSync(folder).filter((name) => existsSync(path.join(folder, name, 'SKILL.md'))) : []
  let total = 0
  for (const skill of skills) {
    const { data } = parseFrontmatter(readFileSync(path.join(folder, skill, 'SKILL.md'), 'utf8'))
    if (data['disable-model-invocation'] === true) continue
    const cost = new RegExp(`^\\s*${skill}\\s+~([\\d,]+)`, 'm').exec(output)?.[1]
    if (!cost) return [`Claude Code reported no cost for ${skill}:\n${output}`]
    total += Number(cost.replaceAll(',', ''))
  }
  console.log(`     ${plugin}: ${skills.length} skill(s), about ${total} tokens in every session (limit ${DISCOVERY_TOKENS})`)
  return total > DISCOVERY_TOKENS ? [`${plugin} is over the limit`] : []
}

try {
  for (const folder of [config, env.HOME, path.join(project, '.claude')]) mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(config, 'settings.json'), JSON.stringify(userSettings, null, 2))
  for (const [file, content] of Object.entries(untouched)) writeFileSync(file, content)
  console.log(`Claude Code ${claude('--version').output.trim()}`)

  const marketplace = JSON.parse(readFileSync(path.join(root, '.claude-plugin/marketplace.json'), 'utf8'))
  const plugins = marketplace.plugins.map((plugin) => plugin.name)

  step('marketplace is valid', succeeds('plugin', 'validate', root, '--strict'))
  for (const plugin of plugins) {
    step(`${plugin} is valid`, succeeds('plugin', 'validate', path.join(root, 'plugins', plugin), '--strict'))
  }

  step('marketplace can be added', succeeds('plugin', 'marketplace', 'add', root))
  for (const plugin of plugins) {
    step(`${plugin} installs`, succeeds('plugin', 'install', `${plugin}@${marketplace.name}`))
    step(`${plugin} stays within its token limit`, discoveryCost(plugin))
  }
  const added = {
    enabledPlugins: plugins.map((plugin) => `${plugin}@${marketplace.name}`),
    extraKnownMarketplaces: [marketplace.name],
  }
  step('install keeps existing settings and files', [...settingsChanges(userSettings, readSettings(), { added }), ...changedFiles()])

  for (const plugin of plugins) step(`${plugin} uninstalls`, succeeds('plugin', 'uninstall', `${plugin}@${marketplace.name}`))
  step('marketplace can be removed', succeeds('plugin', 'marketplace', 'remove', marketplace.name))
  step('uninstall restores settings and files', [...settingsChanges(userSettings, readSettings()), ...changedFiles()])
} catch (error) {
  step('checks can run', [error.message])
} finally {
  rmSync(temp, { recursive: true, force: true })
}

console.log(problems.length ? `\n${problems.length} problem(s) found` : '\nAll plugin checks passed')
process.exitCode = problems.length ? 1 : 0
