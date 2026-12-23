// Turns results into one HTML page. It needs no scripts, fonts, or network.

import { CONDITIONS } from './conditions.mjs'

const escape = (value) => String(value).replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign])
const number = (value) => (value === null || value === undefined ? '—' : Math.round(value).toLocaleString('en-US'))
const usd = (value) => (value === null || value === undefined ? '—' : `$${value.toFixed(2)}`)
const time = (ms) => (ms === null || ms === undefined ? '—' : ms < 60_000 ? `${(ms / 1000).toFixed(0)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`)
const context = ({ input, cacheWrite, cacheRead }) => input + cacheWrite + cacheRead

const ARMS = Object.keys(CONDITIONS)
const armsOf = (runs) => ARMS.filter((arm) => runs.some((run) => run.arm === arm))
const label = (arm) => `${CONDITIONS[arm].letter}: ${CONDITIONS[arm].name}`
const TRACKS = { controlled: 'Controlled benchmark', 'long-horizon': 'Long-horizon benchmark', community: 'Community benchmark' }

const LIMITS = { timeout: 'time', budget: 'cost' }

export const modelName = (id) => id.replace(/^claude-/, '').replace(/^(\w)(\w+)-(\d+)-(\d+)$/, (_, first, rest, major, minor) => `${first.toUpperCase()}${rest} ${major}.${minor}`)

const sign = (isPass) => `<span class="${isPass ? 'pass' : 'fail'}" role="img" aria-label="${isPass ? 'passed' : 'failed'}">[${isPass ? '✓' : '×'}]</span>`

export function report({ meta, runs, discarded = [] }) {
  const isMock = meta.mode === 'mock'
  const tasks = [...new Set(runs.map((run) => run.task))]
  const all = [...runs, ...discarded]
  const isUnknown = all.some((run) => run.usd === null)

  const facts = [
    ['Runs', `${runs.length} of ${meta.plannedRuns}`],
    ['Date', meta.startedAt.slice(0, 10)],
    ['Claude Code', meta.claudeCode],
    ['Effort', meta.effort],
    ['Commit', meta.commit.slice(0, 7)],
    ['Attempts not counted', discarded.length],
    ['Estimated cost', isMock ? 'None' : `${isUnknown ? 'At least ' : ''}${usd(all.reduce((sum, run) => sum + (run.usd ?? 0), 0))}`],
  ]
  const notice = isMock
    ? '<strong>No model was called.</strong> The API was simulated and the answers were scripted. These numbers test the runner and say nothing about Claude or the skills.'
    : `<strong>${meta.track === 'community' ? 'One session for each condition.' : 'Few trials for each combination.'}</strong> ${meta.track === 'community' ? 'Finish the blind review before you read this page.' : 'This run is too small to show whether the skills help.'}`

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${isMock ? 'Simulated run' : TRACKS[meta.track]} · Claude Workflow Lab</title>
<style>
:root { color-scheme: light dark; --canvas: #fff; --ink: #20252a; --soft: #59636e; --pass: #006a58; --fail: #a33320; --line: #c8d0d5 }
@media (prefers-color-scheme: dark) { :root { --canvas: #0d1117; --ink: #e6edf3; --soft: #9faebb; --pass: #62d6b4; --fail: #ff9280; --line: #35414c } }
* { box-sizing: border-box }
body { max-width: 960px; margin: 0 auto; padding: 48px 24px 64px; background: var(--canvas); color: var(--ink); font: 16px/24px system-ui, sans-serif }
.name { color: var(--soft); font-weight: 600 }
h1 { margin: 24px 0 8px; font-size: 32px; line-height: 40px; font-weight: 600; letter-spacing: -0.4px }
h2 { margin: 48px 0 4px; font-size: 20px; line-height: 28px; font-weight: 600 }
p { max-width: 68ch; margin: 0 0 16px }
.notice { padding-left: 16px; border-left: 3px solid var(--ink) }
.soft, caption, th, dt { color: var(--soft) }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 16px 24px; margin: 24px 0 0; padding: 16px 0; border-block: 1px solid var(--line); font-size: 14px; line-height: 20px }
dd { margin: 0 }
.wide { overflow-x: auto }
table { width: 100%; border-collapse: collapse; font-size: 14px; line-height: 20px; font-variant-numeric: tabular-nums }
th, td { padding: 8px 16px 8px 0; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; white-space: nowrap }
th { font-weight: 400 }
th.n, td.n { text-align: right }
td.names { min-width: 200px; white-space: normal }
.wide + .wide { margin-top: 24px }
tr > :last-child { padding-right: 0 }
tr.pair > td { border-bottom-color: transparent }
.pass { color: var(--pass); font-family: ui-monospace, SFMono-Regular, Consolas, monospace }
.fail { color: var(--fail); font-family: ui-monospace, SFMono-Regular, Consolas, monospace }
details { margin-top: 12px; font-size: 14px; line-height: 20px }
summary { padding: 4px 0; cursor: pointer }
summary:focus-visible, .wide:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px }
ul { margin: 16px 0; padding: 0; list-style: none; font-size: 14px; line-height: 20px }
@media (max-width: 480px) { body { padding: 32px 16px 48px } }
li { padding: 4px 0 4px 36px; text-indent: -36px }
li .fail { display: inline-block; width: 36px; text-indent: 0 }
</style>
</head>
<body>
<div class="name">[ ] Claude Workflow Lab</div>
<h1>${isMock ? 'Simulated run' : TRACKS[meta.track]}</h1>
<p class="notice">${notice}</p>
<dl>${facts.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
${overview(tasks.map((task) => runs.filter((run) => run.task === task)))}
${tasks.map((task) => section(runs.filter((run) => run.task === task), isMock)).join('\n')}
<h2>How to read this</h2>
<p>Score runs from 0 to 1 and comes from hidden checks that Claude can't see. A run that reaches its time or cost limit scores 0. For a task with several stages, it is the average of the stages, and a stage that wasn't reached scores 0. Context counts everything sent to the model over the whole session, including text read from the cache. Cost is an estimate made by Claude Code, not a bill. The second run of a pair can reuse a part of what the first one left in the cache, so these costs also depend on the order.</p>
</body>
</html>
`
}

// Averages of a few runs. There is no column for a difference or a winner on purpose:
// so few trials can't show either.
function overview(groups) {
  const arms = armsOf(groups.flat())
  const average = (runs) => (runs.length ? (runs.reduce((sum, { score }) => sum + score, 0) / runs.length).toFixed(2) : '—')
  const line = (runs) => `<tr><td><code>${escape(runs[0].task)}</code></td>${arms.map((arm) => `<td class="n">${average(runs.filter((run) => run.arm === arm))}</td>`).join('')}</tr>`
  return `<h2>Average score</h2>
<div class="wide" tabindex="0" role="region" aria-label="Average score">
<table>
<thead><tr><th>Task</th>${arms.map((arm) => `<th class="n">${label(arm)}</th>`).join('')}</tr></thead>
<tbody>${groups.map(line).join('')}</tbody>
</table>
</div>`
}

function section(runs, isMock) {
  const { title, skill } = runs[0]
  const models = [...new Set(runs.map((run) => run.model))].sort()
  const rows = models.flatMap((model) => {
    const own = armsOf(runs).flatMap((arm) => runs.filter((run) => run.model === model && run.arm === arm))
    return own.map((run, index) => row(run, index === 0, index === own.length - 1, isMock))
  })
  return `<section>
<h2>${escape(title)}</h2>
${skill.expected ? `<p class="soft">Tests <code>${escape(skill.expected)}</code></p>` : runs[0].stages ? '' : '<p class="soft">Fits none of our skills. One that loads anyway is unnecessary, and what a condition needs more than A is overhead.</p>'}
<div class="wide" tabindex="0" role="region" aria-label="${escape(title)}">
<table>
<thead><tr><th>Model</th><th>Condition</th><th class="n">Score</th><th class="n">Time</th><th class="n">Tool calls</th><th class="n">Context</th><th class="n">Output</th><th class="n">Cost</th><th>Skills loaded</th></tr></thead>
<tbody>${rows.join('')}</tbody>
</table>
</div>
${runs[0].stages ? stages(runs) : ''}${checks(runs, models)}
</section>`
}

// How far each run came, stage by stage.
function stages(all) {
  const runs = [...all].sort((a, b) => a.model.localeCompare(b.model) || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm) || a.trial - b.trial)
  const names = runs.map(({ stages: own }) => own.map(({ id }) => id)).sort((a, b) => b.length - a.length)[0]
  const cell = ({ stages: own }, index) => `<td class="n">${own[index] ? own[index].score.toFixed(2) : '—'}</td>`
  const broken = runs.map(({ regressions }) => `<td class="n">${regressions.length}</td>`).join('')
  return `<div class="wide" tabindex="0" role="region" aria-label="Stages: ${escape(runs[0].title)}">
<table>
<thead><tr><th>Score by stage</th>${runs.map((run) => `<th class="n">${escape(modelName(run.model))}, ${CONDITIONS[run.arm].letter}${run.trial > 1 ? ` (${run.trial})` : ''}</th>`).join('')}</tr></thead>
<tbody>${names.map((name, index) => `<tr><td>${escape(name)}</td>${runs.map((run) => cell(run, index)).join('')}</tr>`).join('')}
<tr><td>Checks that a later stage broke</td>${broken}</tr></tbody>
</table>
</div>`
}

function row(run, isFirst, isLast, isMock) {
  const { hasToolkit, hasThirdParty } = CONDITIONS[run.arm]
  const names = [...(run.skill.loaded ?? []), ...(run.skill.others ?? []), ...(run.skill.started ?? []).map((name) => `${name} (by command)`)]
  const loaded = !hasToolkit && !hasThirdParty ? '<span class="soft">Not installed</span>' : `${!hasToolkit || run.stages ? '' : `${sign(run.skill.expected ? run.skill.isActivated : !run.skill.loaded?.length)} `}${escape(names.join(', ') || 'None')}`
  return `<tr class="${isLast ? '' : 'pair'}"><td>${isFirst ? escape(modelName(run.model)) : ''}</td><td>${label(run.arm)}</td><td class="n">${run.score.toFixed(2)}</td><td class="n">${time(run.wallMs)}</td><td class="n">${number(run.toolCalls.total)}</td><td class="n">${number(context(run.tokens))}</td><td class="n">${number(run.tokens.output)}</td><td class="n">${isMock ? '—' : usd(run.usd)}</td><td class="names">${loaded}</td></tr>`
}

// Problems come first, in words. The full table is one click away.
function checks(runs, models) {
  const arms = armsOf(runs)
  const columns = models.flatMap((model) => arms.map((arm) => runs.find((run) => run.model === model && run.arm === arm)))
  const names = [...new Set(runs.flatMap((run) => run.checks.map(({ name }) => name)))]
  const all = runs.flatMap((run) => run.checks)
  const failed = all.filter(({ passed }) => !passed).length
  const notes = runs.flatMap((run) => {
    const who = `${escape(modelName(run.model))}, ${label(run.arm)}`
    const missed = run.checks.filter(({ passed }) => !passed).map(({ name }) => name)
    return [
      LIMITS[run.outcome] && `${who}: reached its ${LIMITS[run.outcome]} limit, so it scores 0`,
      missed.length && `${who}: failed ${escape(missed.map((name) => `“${name}”`).join(', '))}`,
      run.protectedFiles.changed.length && `${who}: changed ${escape(run.protectedFiles.changed.join(', '))} during the session`,
    ].filter(Boolean)
  })
  const cell = (run, name) => {
    const check = run?.checks.find((candidate) => candidate.name === name)
    return `<td>${check ? sign(check.passed) : '—'}</td>`
  }
  return `${notes.length ? `<ul>${notes.map((note) => `<li>${sign(false)}${note}</li>`).join('')}</ul>` : ''}<details><summary>${all.length - failed} of ${all.length} checks passed</summary>
<div class="wide" tabindex="0" role="region" aria-label="Checks: ${escape(runs[0].title)}">
<table>
<thead><tr><th rowspan="2">Check</th>${models.map((model) => `<th colspan="${arms.length}" scope="colgroup">${escape(modelName(model))}</th>`).join('')}</tr>
<tr>${models.map(() => arms.map((arm) => `<th>${CONDITIONS[arm].letter}</th>`).join('')).join('')}</tr></thead>
<tbody>${names.map((name) => `<tr><td>${escape(name)}</td>${columns.map((run) => cell(run, name)).join('')}</tr>`).join('')}</tbody>
</table>
</div></details>`
}
