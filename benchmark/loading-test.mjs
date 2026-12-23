// Prepares a loading test: do the skills load when they should, in the version that was
// evaluated and in the release candidate? It uses `claude plugin eval`, which is part of
// Claude Code. This script never calls a model. It writes the files and shows the commands.
//
//   node benchmark/loading-test.mjs             shows the cases and an estimate
//   node benchmark/loading-test.mjs --prepare   also writes both plugins with their cases
//
// What the results can and can't show is in docs/SKILL_VERSIONS.md.

import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { modelName } from './lib/report.mjs'
import { print, row, title } from './lib/runner.mjs'
import { repository } from './lib/session.mjs'

const read = (file) => JSON.parse(readFileSync(path.join(repository, file), 'utf8'))
const { candidate, models, runs, estimate, maxUsd, approvedToRun, cases } = read('benchmark/loading-test.json')
const manifest = read('plugins/workflow-lab/.claude-plugin/plugin.json')
const versions = [manifest.version, candidate]

const { values: options } = parseArgs({ options: { prepare: { type: 'boolean', default: false } } })
show()
if (options.prepare) prepare()
else print('\n  Add --prepare to write the files. That is free too.')

function show() {
  print('[ ] Claude Workflow Lab, loading test. Nothing has been run.')
  title('Cases')
  for (const [name, { skill, expect }] of Object.entries(cases)) row([name, skill, expect === 'load' ? 'should load' : 'should not load'], [20, 16, 0])
  const sessions = versions.length * Object.keys(cases).length * runs
  title(`${sessions * models.length} sessions: ${versions.join(' and ')}, each case ${runs} times with each model`)
  for (const model of models) {
    const { price } = read('benchmark/plan.json').models.find(({ id }) => id === model)
    // The start of a session is the same every time, so later ones may find it in the cache.
    const cost = (isCached) => {
      const start = estimate.start * (isCached ? price.cacheRead : price.cacheWrite)
      const later = (estimate.requests - 1) * estimate.start * price.cacheRead + estimate.written * price.cacheWrite
      return (sessions * (start + later + estimate.output * price.output)) / 1e6
    }
    row([modelName(model), `$${cost(true).toFixed(2)} to $${cost(false).toFixed(2)}, and stops at $${(maxUsd[model] * versions.length).toFixed(2)}`], [12, 0])
  }
  print('  These are assumptions from loading-test.json, not measurements.')
}

// One copy of the plugin for each version. They differ only in the skills of the candidate.
function prepare() {
  const folder = path.join(repository, 'benchmark/.runs', `loading-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}`)
  for (const version of versions) {
    const plugin = path.join(folder, version, 'workflow-lab')
    cpSync(path.join(repository, 'plugins/workflow-lab'), plugin, { recursive: true })
    if (version === candidate) cpSync(path.join(repository, 'skill-candidates', candidate, 'skills'), path.join(plugin, 'skills'), { recursive: true })
    writeFileSync(path.join(plugin, '.claude-plugin/plugin.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`)
    for (const [name, { skill, expect, prompt }] of Object.entries(cases)) {
      const target = path.join(plugin, 'evals', name)
      mkdirSync(path.join(target, 'graders'), { recursive: true })
      writeFileSync(path.join(target, 'prompt.md'), `---\nmax_turns: 15\nruns: ${runs}\ntags: [${skill}, ${expect}]\n---\n\n${prompt}\n`)
      writeFileSync(path.join(target, 'graders/loads.md'), grader(skill, expect))
    }
  }
  title(`Written to ${path.relative(process.cwd(), folder)}`)
  print(`  Next, ${approvedToRun ? 'approved' : 'but only after the maintainer has approved it, because these commands cost money'}:`)
  for (const model of models) {
    for (const version of versions) print(`  claude plugin eval ${path.relative(process.cwd(), path.join(folder, version, 'workflow-lab'))} --model ${model} --ablation none --no-publish --max-cost-usd ${maxUsd[model]}`)
  }
}

function grader(skill, expect) {
  const count = expect === 'load' ? 'min: 1' : 'min: 0\nmax: 0'
  const text = expect === 'load' ? `Loads ${skill}.` : `Doesn't load ${skill}.`
  return `---\ntype: tool_used\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?${skill}"'\narm: both\n${count}\n---\n\n${text}\n`
}
