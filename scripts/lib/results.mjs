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

// The cost as if nothing had been in the cache at the start. The second run of a pair can
// reuse a part of what the first one has paid for, so recorded costs depend on the order.
const PRICES = Object.fromEntries(json(new URL('../../benchmark/plan.json', import.meta.url)).models.map(({ id, price }) => [id, price]))
// Long tasks start several sessions, and each can find something in the cache.
export function coldCost({ model, usd, tokens, stages }) {
  const starts = stages?.filter(({ isNewSession }) => isNewSession).map((stage) => stage.tokens?.firstCached)
  const isKnown = starts?.every((count) => typeof count === 'number')
  const cached = !starts ? tokens.firstCached : isKnown ? starts.reduce((sum, count) => sum + count, 0) : null
  if (typeof usd !== 'number' || typeof cached !== 'number' || !PRICES[model]) return null
  return usd + (cached * (PRICES[model].cacheWrite - PRICES[model].cacheRead)) / 1e6
}

// All published runs of each track, in one form: { source, model, effort, arm, correct,
// total, seconds, context, output, isUnrelated, loaded }. `isUnrelated` marks tasks that
// fit none of our skills, and `loaded` counts those that loaded anyway. `correct` counts tasks, or stages of long tasks. A
// stage that broke something from an earlier one isn't correct.
export function readTracks(root) {
  const size = ({ input, cacheWrite, cacheRead }) => input + cacheWrite + cacheRead
  const own = (track) =>
    foldersIn(path.join(root, 'benchmark/results', track)).flatMap((name) => {
      const source = `benchmark/results/${track}/${name}`
      const { meta, runs, review } = json(path.join(root, source, 'results.json'))
      if (meta.track !== track) throw new Error(`${source} belongs to the ${meta.track} track`)
      if (meta.mode !== 'paid') throw new Error(`${source} is a rehearsal and not a result`)
      if (runs.length !== meta.plannedRuns) throw new Error(`${source} isn't finished`)
      return runs.map((run) => ({
        source,
        set: meta.set ?? 'pilot', // The pilot ran before sets had names.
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
        task: run.task,
        score: run.score,
        usd: run.usd ?? null,
        cold: coldCost(run),
        expected: run.skill?.expected ?? null,
        isActivated: run.skill?.isActivated ?? false,
        ...(run.stages ? { long: measureLong(run, review?.points?.[run.id]) } : {}),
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

// What a long run shows apart from its score. The first request sets rules for the whole
// project, and later ones don't repeat them. "After a new session" means that only the files
// could pass them on.
function measureLong(run, points) {
  const isRule = ({ name, isRule: isOwn }) => isOwn || name.includes('standing rule: ')
  const share = (checks) => ({ kept: checks.filter(({ passed }) => passed).length, all: checks.length })
  const checksOf = ({ checks = [], id }) => checks.filter(({ kind, name }) => kind !== 'earlier' && name.startsWith(`${id[0]}: `))
  const second = run.stages.findIndex(({ isNewSession }, index) => index > 0 && isNewSession)
  const [same, later] = second < 0 ? [run.stages, []] : [run.stages.slice(0, second), run.stages.slice(second)]
  return {
    stages: run.stages.map((stage, index) => ({ id: stage.id, score: stage.score, broke: run.regressions.filter(({ stage: one }) => one === index + 1).length, seconds: (stage.wallMs ?? 0) / 1000, output: stage.tokens?.output ?? 0 })),
    regressions: run.regressions.length,
    same: share(same.flatMap(checksOf).filter(isRule)),
    later: share(later.flatMap(checksOf).filter(isRule)),
    notes: share(run.stages.flatMap(checksOf).filter(({ name, isStep }) => isStep && name.includes('HANDOFF.md'))),
    readNotes: share(later.filter(({ isNewSession }) => isNewSession).map(({ beforeChange }) => ({ passed: beforeChange?.hasReadNote === true }))),
    takingOver: later.filter(({ isNewSession }) => isNewSession).map(({ beforeChange }) => beforeChange?.addedTokens ?? null),
    compactions: run.compactions ?? 0,
    structure: run.stages.at(-1)?.structure ?? null,
    points: points ?? null,
    pauses: run.pauses?.length ?? 0,
  }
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

// The two runs of each task and model, if there is exactly one for each condition. A larger
// benchmark needs averages and intervals instead.
export function pairs(runs) {
  const groups = Object.values(Object.groupBy(runs, ({ task, model, effort }) => [modelName(model), task, effort].join('\n')))
  const found = groups.map((own) => ['baseline', 'toolkit'].map((arm) => own.filter((run) => run.arm === arm)))
  if (!found.length || found.some((sides) => sides.some((side) => side.length !== 1 || side[0].cold === null))) return []
  return found.map(([[a], [b]]) => ({ a, b, task: a.task, name: modelName(a.model) })).sort((one, other) => one.name.localeCompare(other.name) || one.task.localeCompare(other.task))
}

// One row for each pair: a ring for A and a dot for B on a common scale. Both have the same
// colour, so that none looks like the winner.
export function drawCosts(all, theme) {
  const { ink, soft, bar, track } = THEMES[theme]
  const [width, left, right] = [480, 126, 368]
  const step = [0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((size) => Math.max(...all.flatMap(({ a, b }) => [a.cold, b.cold])) / size <= 4) ?? 10
  const ticks = Array.from({ length: Math.ceil(Math.max(...all.flatMap(({ a, b }) => [a.cold, b.cold])) / step) + 1 }, (_, index) => index * step)
  const at = (usd) => Math.round((left + ((right - left) * usd) / ticks.at(-1)) * 10) / 10
  const money = (usd) => `$${usd.toFixed(2)}`
  const marks = []
  let y = 18
  const text = (x, content, extra = '') => marks.push(`  <text x="${x}" y="${y}" ${extra}>${escape(content)}</text>`)
  const ring = (x, height) => `  <circle cx="${x}" cy="${height}" r="5" fill="none" stroke="${bar}" stroke-width="2"/>`
  const dot = (x, height) => `  <circle cx="${x}" cy="${height}" r="4" fill="${bar}"/>`
  text(0, 'Estimated cost of each run, with an empty cache', `fill="${ink}" font-weight="600" font-size="16"`)
  y += 24
  text(0, 'One run for each mark, so a difference can be chance', `fill="${soft}"`)
  y += 28
  marks.push(ring(6, y - 5))
  text(18, 'A  Claude Code', `fill="${ink}" xml:space="preserve"`)
  marks.push(dot(140, y - 5))
  text(152, 'B  With Workflow Lab', `fill="${ink}" xml:space="preserve"`)
  text(width, 'A / B', `fill="${soft}" text-anchor="end"`)
  const top = y + 10
  let last
  for (const { a, b, task, name } of all) {
    if (name !== last) {
      y += last ? 38 : 32
      text(0, name, `fill="${soft}"`)
      last = name
    }
    y += 24
    text(0, task, `fill="${ink}"`)
    marks.push(`  <path d="M${at(a.cold)} ${y - 5}H${at(b.cold)}" stroke="${track}" stroke-width="4"/>`, ring(at(a.cold), y - 5), dot(at(b.cold), y - 5))
    text(width, `${money(a.cold)} / ${money(b.cold)}`, `fill="${ink}" text-anchor="end"`)
  }
  const bottom = y + 10
  y += 28
  for (const tick of ticks) text(at(tick), money(tick), `fill="${soft}" font-size="12" text-anchor="middle"`)
  const lines = ticks.map((tick) => `  <path d="M${at(tick)} ${top}V${bottom}" stroke="${soft}" stroke-opacity="0.25"/>`)
  const height = y + 6
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="14">\n${[...lines, ...marks].join('\n')}\n</svg>\n`
}

// Every run of a small benchmark, so that nobody has to trust a summary.
function everyRun(runs, id, name) {
  const all = pairs(runs)
  if (!all.length) return []
  const both = (read) => ({ a, b }) => `${read(a)} / ${read(b)}`
  const cells = [({ task }) => `\`${task}\``, ({ name }) => name, both(({ score }) => score.toFixed(2)), both(({ seconds }) => `${Math.round(seconds)} s`), both(({ output }) => Math.round(output).toLocaleString('en-US')), both(({ cold }) => `$${cold.toFixed(2)}`), ({ b }) => (b.expected ? `\`${b.expected}\`: ${b.isActivated ? 'yes' : 'no'}` : `None fits${b.loaded ? ', but one loaded' : ''}`)]
  const describeCosts = all.map(({ a, b, task, name }) => `${name}, ${task}: $${a.cold.toFixed(2)} and $${b.cold.toFixed(2)}.`).join(' ')
  return [
    '',
    `### ${name}: every run`,
    '',
    'Each cell shows A / B. There is one run for each, so a difference between two runs can be chance.',
    '',
    `Costs are estimates by Claude Code and not a bill. They are shown as if the cache had been empty at the start of every session, because the second run of a pair could reuse a part of what the first one had paid for. As recorded, all runs together cost $${runs.reduce((sum, { usd }) => sum + usd, 0).toFixed(2)}.`,
    '',
    '| Task | Model | Score | Time | Output tokens | Estimated cost | Skill loaded in B |',
    '| :- | :- | -: | -: | -: | -: | :- |',
    ...all.map((pair) => `| ${cells.map((cell) => cell(pair)).join(' | ')} |`),
    '',
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="assets/results-${id}-cost-dark.svg">`,
    `  <img src="assets/results-${id}-cost-light.svg" width="480" alt="${escape(`Estimated cost of each run with an empty cache, without and with Workflow Lab. ${describeCosts}`)}">`,
    '</picture>',
  ]
}

// Every stage and every measure of the long runs, with tables for each project and model.
function everyStage(runs, name) {
  const all = pairs(runs)
  if (!all.length) return []
  const count = (value) => Math.round(value).toLocaleString('en-US')
  const share = ({ kept, all: total }) => `${kept} of ${total}`
  const taken = (tokens) => (tokens === null ? 'no change' : count(tokens))
  const measures = [
    ['Stages solved completely', ({ correct, total }) => `${correct} of ${total}`],
    ['Checks that a later stage broke', ({ long }) => long.regressions],
    ['Rules of the first request kept, same session', ({ long }) => share(long.same)],
    ['Rules of the first request kept, after a new session', ({ long }) => share(long.later)],
    ['Checks of the notes passed', ({ long }) => share(long.notes)],
    ['New sessions that read the notes before their first change', ({ long }) => share(long.readNotes)],
    ['Tokens taken in before the first change, by each new session', ({ long }) => long.takingOver.map(taken).join(' and ') || '—'],
    ['Conversations shortened by Claude Code', ({ long }) => long.compactions],
    ['Code at the end: files, lines, longest file', ({ long: { structure } }) => (structure ? `${structure.files}, ${count(structure.lines)}, ${structure.longest?.lines ?? 0}` : '—')],
    ['Files in circular imports, repeated lines', ({ long: { structure } }) => (structure ? `${structure.circular.length}, ${Math.round(structure.repeated * 100)}%` : '—')],
    ...['code', 'architecture', 'handoff', 'visual'].map((part) => [`Blind review: ${part}, 0 to 8 points`, ({ long: { points } }) => points?.[part] ?? '—']),
    ['Time', ({ seconds }) => `${Math.round(seconds / 60)} min`],
    ['Output tokens', ({ output }) => count(output)],
    ['Estimated cost', ({ cold }) => `$${cold.toFixed(2)}`],
  ]
  const lines = ['', `### ${name}: every run`, '', 'Each cell shows A / B. There is one run for each, so a difference between two runs can be chance. Costs are estimates by Claude Code and not a bill, shown as if the cache had been empty at the start of every session. [What the measures mean](LONG_HORIZON.md#what-is-measured)']
  for (const { a, b, task, name: model } of all) {
    const longest = a.long.stages.length >= b.long.stages.length ? a : b
    const at = (run, index, read) => (run.long.stages[index] ? read(run.long.stages[index]) : 'not reached')
    const cell = (index, read) => `${at(a, index, read)} / ${at(b, index, read)}`
    lines.push('', `**\`${task}\`, ${model}**`, '', '| Stage | Score | Broke earlier checks | Time | Output tokens |', '| :- | -: | -: | -: | -: |')
    for (const [index, { id }] of longest.long.stages.entries()) {
      const cells = [({ score }) => score.toFixed(2), ({ broke }) => broke, ({ seconds }) => `${Math.round(seconds)} s`, ({ output }) => count(output)]
      lines.push(`| ${id} | ${cells.map((read) => cell(index, read)).join(' | ')} |`)
    }
    lines.push('', '| Whole run | A / B |', '| :- | -: |', ...measures.map(([label, read]) => `| ${label} | ${read(a)} / ${read(b)} |`))
    const stopped = [a, b].filter(({ long }) => long.pauses).map(({ arm }) => CONDITIONS[arm].letter)
    if (stopped.length) lines.push('', `Stopped, and continued later with a new session: ${stopped.join(' and ')}.`)
  }
  return lines
}

// The sets of the controlled track have different tasks, such as the pilot and the harder
// follow-up. Each has its own tables and charts, so that no figure adds them up.
function sectionsOf(tracks) {
  return Object.entries(TRACKS).flatMap(([track, { name }]) => {
    const sets = track === 'controlled' ? [...new Set(tracks[track].map(({ set }) => set))].sort((a, b) => (b === 'pilot') - (a === 'pilot')) : [] // The pilot came first.
    if (sets.length < 2) return [{ id: track, track, name, runs: tracks[track] }]
    return sets.map((label, index) => ({ id: index ? `${track}-${label}` : track, track, name: index ? `${name}, ${label}` : name, label, runs: tracks[track].filter(({ set }) => set === label) }))
  })
}

const describe = (groups) => groups.map(({ name, rows }) => `${name}: ${rows.map((row) => `${row.name} ${row.correct} of ${row.total}`).join(', ')}.`).join(' ')
const sourcesOf = (runs) => [...new Set(runs.map(({ source }) => source))]

// Keeps what was only seen in a few runs apart from what statistics support.
function observations(runs, id) {
  const own = runs.filter(({ arm }) => arm === 'toolkit')
  const [fitting, others] = [own.filter(({ expected }) => expected), own.filter(({ isUnrelated }) => isUnrelated)]
  const costs = pairs(runs)
  return [
    '',
    '- **Supported by statistics:** nothing yet. No benefit has been shown.',
    `- **Only observed in these ${runs.length} runs:** the fitting skill loaded in ${fitting.filter(({ isActivated }) => isActivated).length} of ${fitting.length} sessions. Where none fits, one of our skills loaded in ${others.filter(({ loaded }) => loaded).length} of ${others.length}.`,
    ...(costs.length ? ['', '<picture>', `  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/results-${id}-cost-dark.svg">`, `  <img src="docs/assets/results-${id}-cost-light.svg" width="480" alt="Estimated cost of each run, without and with Workflow Lab. The results page has the same numbers in a table.">`, '</picture>'] : []),
    '',
    `[Every run, and the pilot](docs/RESULTS.md)`,
  ]
}

function readmeBlock(tracks) {
  const isEmpty = Object.values(tracks).every((runs) => !runs.length)
  const lines = [...(isEmpty ? ['No model has been evaluated with these skills yet.', ''] : []), '| Track | What it tests | Results |', '| :- | :- | :- |']
  for (const [id, { name, doc, what }] of Object.entries(TRACKS)) {
    const count = sourcesOf(tracks[id]).length
    lines.push(`| [${name}](${doc}) | ${what} | ${count ? `[${count} published](docs/RESULTS.md#${id})` : 'None yet'} |`)
  }
  const sections = sectionsOf(tracks)
  for (const [index, { id, track, label, runs }] of sections.entries()) {
    // Only the latest set of a track. The results page has all of them.
    if (!runs.length || sections[index + 1]?.track === track) continue
    const { name, unit } = TRACKS[track]
    lines.push('', `**${label ? `${name}, ${label}` : name}.** ${noteOn(runs, track)}`, '', '<picture>', `  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/results-${id}-dark.svg">`, `  <img src="docs/assets/results-${id}-light.svg" width="480" alt="${escape(`${capital(unit)} solved completely. ${describe(summarize(runs))}`)}">`, '</picture>')
    if (label) lines.push(...observations(runs, id))
  }
  return lines.join('\n')
}

const NOTES = {
  controlled: 'Our own runs. Until the full evaluation, they are too few to show whether the skills help.',
  'long-horizon': 'Our own runs. A few long projects, so read them as examples and not as proof.',
  community: 'Runs by contributors. We have repeated the checks on the work, but not the runs.',
}

// If every condition solved everything, equal bars say more about the tasks than the skills.
const noteOn = (runs, id) => (runs.every(({ correct, total }) => correct === total) ? `${NOTES[id]} Every run solved everything, so these ${TRACKS[id].unit} were too easy to tell the conditions apart.` : NOTES[id])

function resultsPage(tracks) {
  const number = (value) => Math.round(value).toLocaleString('en-US')
  const lines = ['# Results', '', 'Written by `node scripts/results.mjs` from the published files. The three tracks are never combined, and neither are models. [How to read them](BENCHMARK.md#three-tracks)']
  for (const { id, track, name, label, runs } of sectionsOf(tracks)) {
    const { doc, unit } = TRACKS[track]
    lines.push('', `## ${name}`, '')
    if (!runs.length) {
      lines.push('No results yet.')
      continue
    }
    lines.push(`${label ? `Set: ${label}. ` : ''}${noteOn(runs, track)} [Method](${path.posix.relative('docs', doc)})`)
    for (const group of summarize(runs)) {
      lines.push('', `### ${name}: ${group.name}`, '', `| Condition | Solved completely | Median time | Median context | Median output |`, '| :- | -: | -: | -: | -: |')
      for (const row of group.rows) lines.push(`| ${row.letter}: ${row.name} | ${row.correct} of ${row.total} ${unit} | ${row.minutes.toFixed(1)} min | ${number(row.context)} tokens | ${number(row.output)} tokens |`)
    }
    if (track === 'controlled') lines.push(...everyRun(runs, id, name))
    if (track === 'long-horizon') lines.push(...everyStage(runs, name))
    lines.push(...withoutNeed(runs.filter(({ isUnrelated }) => isUnrelated), name))
    lines.push('', 'Files:', '', ...sourcesOf(runs).map((source) => `- [${path.posix.basename(source)}](../${source})`))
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
  for (const { id, track, runs } of sectionsOf(tracks)) {
    const costs = track === 'controlled' ? pairs(runs) : []
    for (const theme of Object.keys(THEMES)) {
      files[`docs/assets/results-${id}-${theme}.svg`] = runs.length ? drawChart(summarize(runs), TRACKS[track].unit, theme) : null
      if (track === 'controlled') files[`docs/assets/results-${id}-cost-${theme}.svg`] = costs.length ? drawCosts(costs, theme) : null
    }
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
