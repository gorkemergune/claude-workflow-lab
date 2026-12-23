// Keeps the results in README.md and docs/RESULTS.md in step with the published files.
//
//   node scripts/results.mjs                              writes the documents and charts
//   node scripts/results.mjs --publish <folder> --name <short-name>
//                                                         copies a finished paid run of the
//                                                         controlled or long-horizon track

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { applyPatch } from '../benchmark/lib/patch.mjs'
import { copyOriginal } from '../benchmark/lib/session.mjs'
import { PRIVATE } from './lib/private.mjs'
import { buildResults } from './lib/results.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const { values: options } = parseArgs({ options: { publish: { type: 'string' }, name: { type: 'string' } } })

try {
  if (options.publish) publish(path.resolve(options.publish), options.name)
  for (const [file, content] of Object.entries(buildResults(root))) {
    const target = path.join(root, file)
    if (content === null) rmSync(target, { force: true })
    else writeFileSync(target, content)
  }
  console.log('[✓] README.md, docs/RESULTS.md, and the charts match the published results')
} catch (error) {
  console.error(`[×] ${error.message}`)
  process.exitCode = 1
}

// Anyone should be able to repeat the checks on the published work.
function checkPatch(file, task) {
  const temp = mkdtempSync(path.join(tmpdir(), 'patch-'))
  try {
    copyOriginal({ folder: task, hasUncommitted: existsSync(path.join(task, 'uncommitted')) }, temp)
    applyPatch(temp, readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${path.basename(path.dirname(file))}: the patch doesn't apply, so nothing was published. ${error.message}`)
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

function publish(folder, name) {
  const { meta, runs, review } = JSON.parse(readFileSync(path.join(folder, 'results.json'), 'utf8'))
  if (meta.mode !== 'paid') throw new Error('this is a rehearsal and not a result')
  if (!['controlled', 'long-horizon'].includes(meta.track)) throw new Error('community results come in through pull requests')
  if (runs.length !== meta.plannedRuns) throw new Error(`only ${runs.length} of ${meta.plannedRuns} runs are finished`)
  if (meta.track === 'long-horizon' && !review?.points) throw new Error('finish the blind review first, before anybody sees the results')
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) throw new Error('choose a short name with --name, in lowercase letters, numbers, and hyphens')
  const target = path.join(root, 'benchmark/results', meta.track, `${meta.startedAt.slice(0, 10)}-${name}`)
  if (existsSync(target)) throw new Error(`${path.relative(root, target)} already exists`)
  // The events of the sessions stay out, because they are large and hard to read through.
  const files = [['results.json'], ['report.html'], ...runs.map(({ id }) => [path.join(id, 'work.patch'), path.join('work', `${id}.patch`)])]
  for (const [file] of files) {
    const text = readFileSync(path.join(folder, file), 'utf8')
    const found = PRIVATE.find(([pattern]) => pattern.test(text))
    if (found) throw new Error(`${file} contains ${found[1]}. Nothing was published`)
  }
  for (const { id, task } of runs) checkPatch(path.join(folder, id, 'work.patch'), path.join(root, meta.track === 'controlled' ? 'benchmark/tasks' : 'benchmark/long-horizon', task))
  mkdirSync(path.join(target, 'work'), { recursive: true })
  for (const [file, as = file] of files) cpSync(path.join(folder, file), path.join(target, as))
  console.log(`[✓] ${path.relative(root, target)}: ${readdirSync(target).length} entries. Read them before you commit`)
}
