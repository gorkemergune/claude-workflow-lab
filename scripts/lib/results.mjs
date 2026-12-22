// Turns published results into the block in README.md, docs/RESULTS.md, and the charts.
// Every track has its own numbers and its own chart. Nothing here combines them.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { CONDITIONS } from '../../benchmark/lib/conditions.mjs'
import { modelName } from '../../benchmark/lib/report.mjs'

export const TRACKS = {
  controlled: { name: 'Controlled', doc: 'docs/BENCHMARK.md', what: 'One skill at a time, on short tasks', unit: 'tasks' },
  'long-horizon': { name: 'Long-horizon', doc: 'docs/LONG_HORIZON.md', what: 'Projects that grow over six stages', unit: 'stages' },
  community: { name: 'Community', doc: 'docs/COMMUNITY_BENCHMARK.md', what: 'Eight small projects, run by contributors', unit: 'tasks' },
}
const ARMS = Object.keys(CONDITIONS)
const START = '<!-- results:start -->'
const END = '<!-- results:end -->'
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n') // Git can change line endings on Windows.
const json = (file) => JSON.parse(read(file))
const foldersIn = (folder) => (existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort() : [])

// All published runs of each track, in one form: { source, model, effort, arm, correct,
// total, seconds, context, output, isUnrelated, loaded }. `isUnrelated` marks tasks that
// fit none of our skills, and `loaded` counts those that loaded anyway. `correct` counts tasks, or stages of long tasks. A
// stage that broke something from an earlier one isn't correct.
export function readTracks(root) {
  const size = ({ input, cacheWrite, cacheRead }) => input + cacheWrite + cacheRead
  const own = (track) =>
    foldersIn(path.join(root, 'benchmark/results', track)).flatMap((name) => {
      const source = `benchmark/results/${track}/${name}`
      const { meta, runs } = json(path.join(root, source, 'results.json'))
      if (meta.track !== track) throw new Error(`${source} belongs to the ${meta.track} track`)
      if (meta.mode !== 'paid') throw new Error(`${source} is a rehearsal and not a result`)
      if (runs.length !== meta.plannedRuns) throw new Error(`${source} isn't finished`)
      return runs.map((run) => ({
        source,
        date: meta.startedAt.slice(0, 10),
        model: run.model,
        effort: meta.effort,
        arm: run.arm,
        correct: run.stages ? run.stages.filter(({ score }, index) => score === 1 && !run.regressions.some(({ stage }) => stage === index + 1)).length : Number(run.score === 1),
        total: run.stages ? run.plannedStages : 1,
        seconds: run.wallMs / 1000,
        context: size(run.tokens),
        output: run.tokens.output,
        isUnrelated: !run.stages && run.skill?.expected === null,
        loaded: run.skill?.loaded?.length ?? 0,
      }))
    })
  const verified = path.join(root, 'community-benchmarks/verified.json')
  const community = Object.keys(existsSync(verified) ? json(verified) : {}).sort().flatMap((name) => {
    const source = `community-benchmarks/results/${name}`
    const { date, model, effort, topics } = json(path.join(root, source, 'result.json'))
    const isUnrelated = (topic) => {
      const file = path.join(root, 'community-benchmarks/topics', topic, 'task.json')
      return existsSync(file) && json(file).skill === null
    }
    return topics.flatMap(({ topic, runs }) => Object.entries(runs).map(([arm, run]) => ({ isUnrelated: isUnrelated(topic), loaded: run.skillsLoaded.filter((name) => name.startsWith('workflow-lab:')).length, source, date, model, effort, arm, correct: Number(run.score === 1), total: 1, seconds: run.wallSeconds, context: size(run.tokens), output: run.tokens.output })))
  })
  return { controlled: own('controlled'), 'long-horizon': own('long-horizon'), community }
}

// One group for each model and effort, because results are never combined across models.
// A condition is left out if it wasn't used for every task, since its numbers would then
// come from other tasks than the rest.
export function summarize(runs) {
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)]
  const groups = Object.groupBy(runs, ({ model, effort }) => `${modelName(model)}, ${effort} effort`)
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([name, own]) => {
    const most = Math.max(...ARMS.map((arm) => own.filter((run) => run.arm === arm).length))
    const rows = ARMS.map((arm) => ({ arm, runs: own.filter((run) => run.arm === arm) }))
      .filter(({ runs: used }) => used.length === most)
      .map(({ arm, runs: used }) => ({
        arm,
        name: CONDITIONS[arm].name,
        letter: CONDITIONS[arm].letter,
        correct: used.reduce((sum, { correct }) => sum + correct, 0),
        total: used.reduce((sum, { total }) => sum + total, 0),
        minutes: median(used.map(({ seconds }) => seconds)) / 60,
        context: median(used.map(({ context }) => context)),
        output: median(used.map(({ output }) => output)),
        runs: used.length,
        activated: used.filter(({ loaded }) => loaded > 0).length,
      }))
    return { name, rows }
  })
}

const THEMES = {
  light: { ink: '#181a20', soft: '#59636e', bar: '#d9441a', track: '#f8ddd4' },
  dark: { ink: '#e6edf3', soft: '#9faebb', bar: '#f0633a', track: '#43281f' },
}
const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`
const escape = (text) => String(text).replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign])

// A list of meters: a name, a figure, and a bar for each condition. All bars have the same
// colour, so that none looks like the winner. The background is transparent.
export function drawChart(groups, unit, theme) {
  const { ink, soft, bar, track } = THEMES[theme]
  const width = 480
  const parts = []
  let y = 18
  const text = (x, content, extra = '') => parts.push(`  <text x="${x}" y="${y}" ${extra}>${escape(content)}</text>`)
  text(0, `${capital(unit)} solved completely`, `fill="${ink}" font-weight="600" font-size="16"`)
  for (const { name, rows } of groups) {
    y += 34
    text(0, name, `fill="${soft}"`)
    for (const row of rows) {
      y += 26
      text(0, `${row.letter}  ${row.name}`, `fill="${ink}" xml:space="preserve"`)
      text(width, `${row.correct} of ${row.total}`, `fill="${ink}" text-anchor="end"`)
      y += 8
      const length = Math.round((width * row.correct) / row.total)
      parts.push(`  <rect y="${y}" width="${width}" height="8" rx="4" fill="${track}"/>`)
      // Square at the start and round at the end, unless it is full.
      if (length) parts.push(`  <path d="M0 ${y}h${Math.max(0, length - 4)}a4 4 0 0 1 0 8h-${Math.max(0, length - 4)}z" fill="${bar}"/>`)
      y += 8
    }
  }
  const height = y + 4
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="14">\n${parts.join('\n')}\n</svg>\n`
}

const describe = (groups) => groups.map(({ name, rows }) => `${name}: ${rows.map((row) => `${row.name} ${row.correct} of ${row.total}`).join(', ')}.`).join(' ')
const sourcesOf = (runs) => [...new Set(runs.map(({ source }) => source))]

function readmeBlock(tracks) {
  const isEmpty = Object.values(tracks).every((runs) => !runs.length)
  const lines = [...(isEmpty ? ['No model has been evaluated with these skills yet.', ''] : []), '| Track | What it tests | Results |', '| :- | :- | :- |']
  for (const [id, { name, doc, what }] of Object.entries(TRACKS)) {
    const count = sourcesOf(tracks[id]).length
    lines.push(`| [${name}](${doc}) | ${what} | ${count ? `[${count} published](docs/RESULTS.md#${id})` : 'None yet'} |`)
  }
  for (const [id, { name, unit }] of Object.entries(TRACKS)) {
    if (!tracks[id].length) continue
    lines.push('', `**${name}.** ${NOTES[id]}`, '', '<picture>', `  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/results-${id}-dark.svg">`, `  <img src="docs/assets/results-${id}-light.svg" width="480" alt="${escape(`${capital(unit)} solved completely. ${describe(summarize(tracks[id]))}`)}">`, '</picture>')
  }
  return lines.join('\n')
}

const NOTES = {
  controlled: 'Our own runs. Until the full evaluation, they are too few to show whether the skills help.',
  'long-horizon': 'Our own runs. A few long projects, so read them as examples and not as proof.',
  community: 'Runs by contributors. We have repeated the checks on the work, but not the runs.',
}

function resultsPage(tracks) {
  const number = (value) => Math.round(value).toLocaleString('en-US')
  const lines = ['# Results', '', 'Written by `node scripts/results.mjs` from the published files. The three tracks are never combined, and neither are models. [How to read them](BENCHMARK.md#three-tracks)']
  for (const [id, { name, doc, unit }] of Object.entries(TRACKS)) {
    lines.push('', `## ${name}`, '')
    if (!tracks[id].length) {
      lines.push('No results yet.')
      continue
    }
    lines.push(`${NOTES[id]} [Method](${path.posix.relative('docs', doc)})`)
    for (const group of summarize(tracks[id])) {
      lines.push('', `### ${name}: ${group.name}`, '', `| Condition | Solved completely | Median time | Median context | Median output |`, '| :- | -: | -: | -: | -: |')
      for (const row of group.rows) lines.push(`| ${row.letter}: ${row.name} | ${row.correct} of ${row.total} ${unit} | ${row.minutes.toFixed(1)} min | ${number(row.context)} tokens | ${number(row.output)} tokens |`)
    }
    lines.push(...withoutNeed(tracks[id].filter(({ isUnrelated }) => isUnrelated), name))
    lines.push('', 'Files:', '', ...sourcesOf(tracks[id]).map((source) => `- [${path.posix.basename(source)}](../${source})`))
  }
  return `${lines.join('\n')}\n`
}

// What the toolkit costs where it can't help. Compare each row with A.
function withoutNeed(runs, name) {
  if (!runs.length) return []
  const number = (value) => Math.round(value).toLocaleString('en-US')
  return [
    '',
    `### ${name}: tasks that fit none of our skills`,
    '',
    'They are also part of the tables above. A Workflow Lab skill that loads here is unnecessary, and what a condition needs more than A is overhead.',
    ...summarize(runs).flatMap((group) => [
      '',
      `**${group.name}**`,
      '',
      '| Condition | Loaded one of our skills | Median time | Median context | Median output |',
      '| :- | -: | -: | -: | -: |',
      ...group.rows.map((row) => `| ${row.letter}: ${row.name} | ${CONDITIONS[row.arm].hasToolkit ? `${row.activated} of ${row.runs}` : 'Not installed'} | ${row.minutes.toFixed(1)} min | ${number(row.context)} tokens | ${number(row.output)} tokens |`),
    ]),
  ]
}

// The files as they should be: { path: content }, with null for charts that shouldn't exist.
export function buildResults(root) {
  const tracks = readTracks(root)
  const readme = read(path.join(root, 'README.md'))
  const [start, end] = [readme.indexOf(START), readme.indexOf(END)]
  if (start < 0 || end < start) throw new Error(`README.md needs the lines ${START} and ${END}`)
  const files = {
    'README.md': `${readme.slice(0, start + START.length)}\n\n${readmeBlock(tracks)}\n\n${readme.slice(end)}`,
    'docs/RESULTS.md': resultsPage(tracks),
  }
  for (const [id, { unit }] of Object.entries(TRACKS)) {
    for (const theme of Object.keys(THEMES)) files[`docs/assets/results-${id}-${theme}.svg`] = tracks[id].length ? drawChart(summarize(tracks[id]), unit, theme) : null
  }
  return files
}

export function checkResults(root) {
  try {
    return Object.entries(buildResults(root))
      .filter(([file, content]) => (existsSync(path.join(root, file)) ? read(path.join(root, file)) : null) !== content)
      .map(([file]) => ({ file, message: "doesn't match the published results. Run node scripts/results.mjs" }))
  } catch (error) {
    return [{ file: 'benchmark/results', message: error.message }]
  }
}
