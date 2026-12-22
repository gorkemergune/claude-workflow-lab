// Turns results into one HTML page. It needs no scripts, fonts, or network.

const escape = (value) => String(value).replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign])
const number = (value) => (value === null || value === undefined ? '—' : Math.round(value).toLocaleString('en-US'))
const usd = (value) => (value === null || value === undefined ? '—' : `$${value.toFixed(2)}`)
const time = (ms) => (ms === null || ms === undefined ? '—' : ms < 60_000 ? `${(ms / 1000).toFixed(0)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`)
const context = ({ input, cacheWrite, cacheRead }) => input + cacheWrite + cacheRead

const LIMITS = { timeout: 'time', budget: 'cost' }

export const modelName = (id) => id.replace(/^claude-/, '').replace(/^(\w)(\w+)-(\d+)-(\d+)$/, (_, first, rest, major, minor) => `${first.toUpperCase()}${rest} ${major}.${minor}`)

const sign = (isPass) => `<span class="${isPass ? 'pass' : 'fail'}" role="img" aria-label="${isPass ? 'passed' : 'failed'}">[${isPass ? '✓' : '×'}]</span>`

export function report({ meta, runs }) {
  const isMock = meta.mode === 'mock'
  const tasks = [...new Set(runs.map((run) => run.task))]
  const total = (key) => runs.reduce((sum, run) => sum + (key(run) ?? 0), 0)

  const facts = [
    ['Runs', `${runs.length} of ${meta.plannedRuns}`],
    ['Date', meta.startedAt.slice(0, 10)],
    ['Claude Code', meta.claudeCode],
    ['Effort', meta.effort],
    ['Commit', meta.commit.slice(0, 7)],
    ['Estimated cost', isMock ? 'None' : usd(total((run) => run.usd))],
  ]
  const notice = isMock
    ? '<strong>No model was called.</strong> The API was simulated and the answers were scripted. These numbers test the runner and say nothing about Claude or the skills.'
    : '<strong>One trial for each combination.</strong> This run shows whether the benchmark works and what it costs. It is too small to show whether the skills help.'

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${isMock ? 'Simulated run' : 'Pilot'} · Claude Workflow Lab</title>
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
<h1>${isMock ? 'Simulated run' : 'Pilot results'}</h1>
<p class="notice">${notice}</p>
<dl>${facts.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
${overview(tasks.map((task) => runs.filter((run) => run.task === task)))}
${tasks.map((task) => section(runs.filter((run) => run.task === task), isMock)).join('\n')}
<h2>How to read this</h2>
<p>Score runs from 0 to 1 and comes from hidden checks that Claude can't see. A run that reaches its time or cost limit scores 0. Context counts everything sent to the model over the whole session, including text read from the cache. Cost is an estimate made by Claude Code, not a bill.</p>
</body>
</html>
`
}

// Averages of a few runs. There is no column for a difference or a winner on purpose:
// one trial for each combination can't show either.
function overview(groups) {
  const average = (runs) => (runs.length ? (runs.reduce((sum, { score }) => sum + score, 0) / runs.length).toFixed(2) : '—')
  const line = (runs) => {
    const [baseline, toolkit] = ['baseline', 'toolkit'].map((arm) => runs.filter((run) => run.arm === arm))
    return `<tr><td><code>${escape(runs[0].skill.expected)}</code></td><td class="n">${average(baseline)}</td><td class="n">${average(toolkit)}</td><td class="n">${toolkit.filter((run) => run.skill.isActivated).length} of ${toolkit.length}</td></tr>`
  }
  return `<h2>Average score</h2>
<div class="wide" tabindex="0" role="region" aria-label="Average score">
<table>
<thead><tr><th>Skill</th><th class="n">Baseline</th><th class="n">Toolkit</th><th class="n">Loaded</th></tr></thead>
<tbody>${groups.map(line).join('')}</tbody>
</table>
</div>`
}

function section(runs, isMock) {
  const { title, skill } = runs[0]
  const models = [...new Set(runs.map((run) => run.model))].sort()
  const rows = models.flatMap((model) =>
    ['baseline', 'toolkit'].flatMap((arm, index) => runs.filter((run) => run.model === model && run.arm === arm).map((run) => row(run, index === 0, isMock))),
  )
  return `<section>
<h2>${escape(title)}</h2>
<p class="soft">Tests <code>${escape(skill.expected)}</code></p>
<div class="wide" tabindex="0" role="region" aria-label="${escape(title)}">
<table>
<thead><tr><th>Model</th><th>Condition</th><th class="n">Score</th><th>Skill loaded</th><th class="n">Time</th><th class="n">Tool calls</th><th class="n">Context</th><th class="n">Output</th><th class="n">Cost</th></tr></thead>
<tbody>${rows.join('')}</tbody>
</table>
</div>
${checks(runs, models)}
</section>`
}

function row(run, isFirst, isMock) {
  const loaded = run.arm === 'baseline' ? '<span class="soft">Not installed</span>' : `${sign(run.skill.isActivated)} ${run.skill.isActivated ? 'Yes' : 'No'}`
  return `<tr class="${isFirst ? 'pair' : ''}"><td>${isFirst ? escape(modelName(run.model)) : ''}</td><td>${run.arm === 'baseline' ? 'Baseline' : 'With toolkit'}</td><td class="n">${run.score.toFixed(2)}</td><td>${loaded}</td><td class="n">${time(run.wallMs)}</td><td class="n">${number(run.toolCalls.total)}</td><td class="n">${number(context(run.tokens))}</td><td class="n">${number(run.tokens.output)}</td><td class="n">${isMock ? '—' : usd(run.usd)}</td></tr>`
}

// Problems come first, in words. The full table is one click away.
function checks(runs, models) {
  const columns = models.flatMap((model) => ['baseline', 'toolkit'].map((arm) => runs.find((run) => run.model === model && run.arm === arm)))
  const names = [...new Set(runs.flatMap((run) => run.checks.map(({ name }) => name)))]
  const all = runs.flatMap((run) => run.checks)
  const failed = all.filter(({ passed }) => !passed).length
  const notes = runs.flatMap((run) => {
    const who = `${escape(modelName(run.model))}, ${run.arm === 'baseline' ? 'baseline' : 'with toolkit'}`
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
<thead><tr><th rowspan="2">Check</th>${models.map((model) => `<th colspan="2" scope="colgroup">${escape(modelName(model))}</th>`).join('')}</tr>
<tr>${models.map(() => '<th>Baseline</th><th>Toolkit</th>').join('')}</tr></thead>
<tbody>${names.map((name) => `<tr><td>${escape(name)}</td>${columns.map((run) => cell(run, name)).join('')}</tr>`).join('')}</tbody>
</table>
</div></details>`
}
