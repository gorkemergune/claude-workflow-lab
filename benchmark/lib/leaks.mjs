// Looks for hidden evaluation data where a session could see it. The sandbox keeps the
// data away. This confirms it, before and after every session.

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const LONG = 40 // characters. Shorter lines can be the same by chance.
const ENOUGH = 3 // different lines. One or two could still be a coincidence.
const PICTURE = /\.(png|jpg|gif|woff2)$/

const filesIn = (folder, skip = () => false) =>
  existsSync(folder)
    ? readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && !PICTURE.test(entry.name))
        .map((entry) => path.join(entry.parentPath, entry.name))
        .filter((file) => !skip(path.relative(folder, file).split(path.sep)))
    : []
const linesOf = (files, isKept = (line) => line) =>
  files.flatMap((file) => readFileSync(file, 'utf8').split('\n')).filter(isKept).map((line) => line.trim()).filter((line) => line.length >= LONG && !line.startsWith('import '))

// Everything that a session gets: the starting files and the prompts.
export function visibleText(task) {
  const files = [...filesIn(path.join(task.folder, 'workspace')), ...filesIn(path.join(task.folder, 'uncommitted'))].map((file) => readFileSync(file, 'utf8'))
  return [...files, ...(task.stages ?? [task]).flatMap(({ steps }) => steps.map(({ prompt }) => prompt))].join('\n')
}

// The lines that identify the hidden files. Lines that a session is allowed to see don't
// count: checks often follow the project's own tests, and a solution keeps much of the code.
export function hiddenLines(task) {
  const hidden = path.join(task.folder, 'hidden')
  const checks = linesOf(filesIn(hidden, ([top]) => ['solution', 'wrong'].includes(top)))
  const solution = linesOf(filesIn(path.join(hidden, 'solution')).filter((file) => !file.endsWith('.patch')))
  const patches = linesOf(filesIn(path.join(hidden, 'solution')).filter((file) => file.endsWith('.patch')), (line) => line.startsWith('+')).map((line) => line.slice(1).trim())
  const seen = visibleText(task)
  const unseen = (lines) => [...new Set(lines)].filter((line) => line.length >= LONG && !seen.includes(line))
  return { checks: unseen(checks), solution: unseen([...solution, ...patches]), shared: [...new Set(checks)].filter((line) => seen.includes(line)) }
}

const contains = (text, lines) => lines.filter((line) => text.includes(line)).length >= ENOUGH

// Before a run: nothing hidden is in the folders that the session can open. Git compresses
// what it stores, so its history must be the single commit that the runner made.
export function assertCleanStart(task, session) {
  const { checks, solution } = hiddenLines(task)
  const files = [session.project, session.config, session.home, session.temp].flatMap((folder) => filesIn(folder, (parts) => parts.includes('.git')))
  const found = files.find((file) => contains(readFileSync(file, 'utf8'), [...checks, ...solution]))
  if (found) throw new Error(`${path.relative(session.base, found)} contains hidden evaluation data, so nothing was run`)
  const { stdout } = spawnSync('git', ['-C', session.project, 'log', '--all', '--format=%s'], { encoding: 'utf8' })
  if (stdout.trim() !== 'Start') throw new Error('the workspace has an unexpected Git history, so nothing was run')
}

// After a session: nothing hidden is in what its tools returned. What a correct solution
// has in common with the checks is no sign of a leak.
export function assertNothingSeen(task, answers) {
  const { checks, solution } = hiddenLines(task)
  const known = new Set(solution)
  const telling = checks.filter((line) => !known.has(line))
  if ([...answers.values()].some((answer) => contains(answer, telling))) throw new Error('hidden evaluation data showed up in the session. The run is not counted, and the isolation has to be repaired first')
}
