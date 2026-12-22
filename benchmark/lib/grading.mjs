// Runs hidden checks and test files after a session has ended.

import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { stepsOf } from './steps.mjs'

const lib = fileURLToPath(new URL('.', import.meta.url))

export function testFiles(project) {
  return readdirSync(project, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /[.-]test\.[cm]?js$|^test\.[cm]?js$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !path.relative(project, file).split(path.sep).includes('node_modules'))
    .sort()
}

// Test files can contain code that Claude wrote. Node's permission model keeps them
// from changing files outside the scratch folder. It limits accidents, not attacks.
export function runTests(file, { project, scratch, timeout = 30_000, env: extra = {}, only }) {
  const { args, env } = permissions(file, { project, scratch })
  const pattern = only === undefined ? [] : [`--test-name-pattern=/^${only.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$/`]
  const run = spawnSync(process.execPath, [...args, ...pattern, '--test-reporter=tap', file], { cwd: project, env: { ...env, ...extra }, encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 64e6 })
  const tests = [...run.stdout.matchAll(/^(not )?ok \d+ - (.*?)( # (?:SKIP|TODO).*)?$/gm)]
    .filter(([, , , directive]) => !directive)
    .map(([, failed, name]) => ({ name: name.replace(/\\([#\\])/g, '$1'), passed: !failed }))
  return { isOk: run.status === 0 && !run.error, tests, output: `${run.stdout}${run.stderr}`.slice(-4000) }
}

// Code that never ends, or that ends the whole program, also takes away the results of
// the other checks. Then every check runs alone, and one without a result has failed.
export function runChecks(file, options) {
  const { tests } = runTests(file, options)
  const listed = spawnSync(process.execPath, [path.join(lib, 'list-tests.mjs'), file], { env: { PATH: process.env.PATH, ...options.env }, encoding: 'utf8' })
  if (listed.status !== 0) throw new Error(`can't list the checks in ${file}: ${listed.stderr.slice(-300)}`)
  const names = JSON.parse(listed.stdout)
  if (names.every((name) => tests.some((test) => test.name === name))) return tests
  return names.map((name) => runTests(file, { ...options, only: name, timeout: 10_000 }).tests.find((test) => test.name === name) ?? { name, passed: false, detail: ['it never finished'] })
}

function permissions(file, { project, scratch }) {
  const temp = path.join(scratch, 'tmp')
  mkdirSync(temp, { recursive: true })
  const real = (folder) => realpathSync(folder)
  const readable = [lib, path.dirname(file), project, scratch].flatMap((folder) => [folder, real(folder)])
  const args = [
    '--permission',
    ...new Set(readable.map((folder) => `--allow-fs-read=${path.join(folder, '*')}`)),
    `--allow-fs-write=${path.join(real(temp), '*')}`,
    '--allow-child-process',
  ]
  const env = { PATH: process.env.PATH, PROJECT: real(project), SCRATCH: real(temp), TMPDIR: real(temp), TZ: 'UTC', NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import=${pathToFileURL(path.join(real(lib), 'allow-sync.mjs')).href}` }
  if (process.platform === 'win32') Object.assign(env, { SystemRoot: process.env.SystemRoot, TEMP: real(temp), TMP: real(temp) })
  return { args, env }
}

// Node.js can't measure coverage under its permission model, so the operating system
// closes the computer instead: files can change only in the scratch folder, and there
// is no network. Returns null where that isn't possible.
function closedCommand(scratch) {
  const works = (command) => spawnSync(command[0], [...command.slice(1), process.execPath, '--version']).status === 0
  const command =
    process.platform === 'darwin'
      ? ['/usr/bin/sandbox-exec', '-p', `(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (subpath ${JSON.stringify(scratch)}) (literal "/dev/null"))`]
      : ['bwrap', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--bind', scratch, scratch, '--unshare-net', '--die-with-parent']
  return process.platform !== 'win32' && works(command) ? command : null
}

// Starts a program of the project that prints its port, with the same limits as tests.
export async function startServer(file, { project, scratch, env: extra = {} }) {
  const { args, env } = permissions(file, { project, scratch })
  const child = spawn(process.execPath, [...args.filter((arg) => arg !== '--allow-child-process'), file], { cwd: project, env: { ...env, PORT: '0', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  const port = await new Promise((resolve) => {
    const look = (text) => {
      const found = /(?:localhost|127\.0\.0\.1):(\d+)/.exec((output += text))
      if (found) resolve(Number(found[1]))
    }
    child.stdout.setEncoding('utf8').on('data', look)
    child.stderr.setEncoding('utf8').on('data', look)
    child.once('exit', () => resolve(null))
    setTimeout(() => resolve(null), 10_000).unref()
  })
  const stop = () => new Promise((resolve) => (child.exitCode !== null || child.signalCode ? resolve() : (child.once('exit', resolve), child.kill('SIGKILL'))))
  if (port) return { url: `http://127.0.0.1:${port}/`, stop }
  await stop()
  throw new Error(`the server didn't start: ${output.slice(-300)}`)
}

// The share of lines that the project's own tests run. Node.js leaves out files that no
// test loads, so those are added with none of their lines covered. A name that starts
// with ! leaves a file out.
export function measureCoverage(project, { folders, scratch }) {
  const isLeftOut = (file) => folders.includes(`!${path.relative(realpathSync(project), file).replaceAll(path.sep, '/')}`)
  const sources = folders
    .filter((folder) => !folder.startsWith('!'))
    .flatMap((folder) => (existsSync(path.join(project, folder)) ? readdirSync(path.join(project, folder), { recursive: true, withFileTypes: true }) : []))
    .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name))
    .map((entry) => realpathSync(path.join(entry.parentPath, entry.name)))
    .filter((file) => !isLeftOut(file) && !testFiles(project).some((test) => realpathSync(test) === file))
  if (!testFiles(project).length || !sources.length) return null
  const temp = path.join(scratch, 'tmp')
  mkdirSync(temp, { recursive: true })
  const closed = closedCommand(realpathSync(scratch))
  if (!closed) return null
  const env = { PATH: process.env.PATH, HOME: temp, TMPDIR: realpathSync(temp), TZ: 'UTC', NODE_NO_WARNINGS: '1' }
  const covered = new Map(sources.map((file) => [file, new Set()]))
  const total = new Map(sources.map((file) => [file, readFileSync(file, 'utf8').trimEnd().split('\n').length]))
  for (const test of testFiles(project)) {
    const run = [...closed, process.execPath, '--test', '--experimental-test-coverage', '--test-reporter=lcov', test]
    const { stdout } = spawnSync(run[0], run.slice(1), { cwd: project, env, encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL', maxBuffer: 64e6 })
    for (const record of stdout.split('end_of_record')) {
      const file = /^SF:(.*)$/m.exec(record)?.[1]
      const lines = file && covered.get(path.resolve(realpathSync(project), file))
      if (lines) for (const [, line, count] of record.matchAll(/^DA:(\d+),(\d+)/gm)) if (Number(count) > 0) lines.add(Number(line))
    }
  }
  const sum = (values) => [...values].reduce((all, value) => all + value, 0)
  return Math.round((sum([...covered.values()].map((lines) => lines.size)) / sum(total.values())) * 100) / 100
}

// The name of a hidden test says what it is for. "keep: …" worked before the session and
// must still work. "must: …" is asked for and can't be missing, such as rejecting forged
// payments. If one of these two fails, the score is 0. "skill: …" is something that a
// fitting skill should improve. It is reported, but isn't part of the score. Everything
// else is what the task asks for.
export function scoreChecks(tests) {
  const checks = tests.map(({ name, passed, detail }) => {
    const [, kind = 'new', text] = /^(?:(keep|must|skill): )?(.*)$/s.exec(name)
    return { name: text, passed, kind, ...(detail ? { detail } : {}) }
  })
  const asked = checks.filter(({ kind }) => kind === 'new' || kind === 'must')
  const isBroken = checks.some(({ kind, passed }) => (kind === 'keep' || kind === 'must') && !passed)
  return { score: isBroken || !asked.length ? 0 : asked.filter(({ passed }) => passed).length / asked.length, checks }
}

// For tasks with several stages. A name such as "2: …" says which stage asked for it. Only
// what the current stage asks for counts for its score. The rest shows what later stages broke.
export function scoreStage(tests, stage) {
  const checks = tests.map(({ name, passed, detail }) => {
    const [, isSkill, from, text] = /^(skill: )?(\d+): (.*)$/s.exec(name)
    return { name: `${from}: ${text}`, passed, kind: isSkill ? 'skill' : Number(from) === stage ? 'new' : 'earlier', ...(detail ? { detail } : {}) }
  })
  const asked = checks.filter(({ kind }) => kind === 'new')
  return { score: asked.length ? asked.filter(({ passed }) => passed).length / asked.length : 0, checks }
}

export function ownTests(project, scratch) {
  const results = testFiles(project).map((file) => runTests(file, { project, scratch }))
  return { count: results.reduce((sum, { tests }) => sum + tests.length, 0), isOk: results.length > 0 && results.every(({ isOk }) => isOk) }
}

// Whether the project's own tests notice when some of its files are replaced, for
// example by the original ones that still have the bug.
export function noticesChange(project, replacement, files, scratch) {
  const copy = path.join(scratch, 'changed')
  rmSync(copy, { recursive: true, force: true })
  cpSync(project, copy, { recursive: true })
  for (const file of files) cpSync(path.join(replacement, file), path.join(copy, file), { recursive: true })
  return !ownTests(copy, scratch).isOk
}

// Puts hidden faults, one at a time, into the reference solution and runs the project's own
// tests on it. Returns nothing if those tests can't be used that way, for example because
// they also test helpers that only this project has.
export function testsNotice(project, { hidden, source, scratch }) {
  const copy = path.join(scratch, 'faults')
  cpSync(project, copy, { recursive: true })
  const passes = (code) => (writeFileSync(path.join(copy, source), code), ownTests(copy, scratch).isOk)
  const correct = readFileSync(path.join(hidden, 'solution', source), 'utf8')
  if (!passes(correct)) return []
  return JSON.parse(readFileSync(path.join(hidden, 'faults.json'), 'utf8')).map(({ name, find, replace }) => {
    if (correct.split(find).length !== 2) throw new Error(`The fault "${name}" doesn't match the code exactly once`)
    return { name: `skill: the project's tests notice: ${name}`, passed: !passes(correct.replace(find, () => replace)) }
  })
}

// Every task keeps its checks in `hidden`, which the session can never read.
export async function gradeTask(folder, { project, original, scratch, artifacts, stage }) {
  mkdirSync(scratch, { recursive: true })
  const { grade } = await import(pathToFileURL(path.join(folder, 'hidden/grade.mjs')))
  return grade({ project, original, scratch, artifacts, stage })
}

export function readTask(folder) {
  const read = (name) => readFileSync(path.join(folder, name), 'utf8')
  const task = JSON.parse(read('task.json'))
  return {
    id: path.basename(folder),
    folder,
    protected: [],
    ...task,
    ...(task.stages
      ? { stages: task.stages.map((stage) => ({ ...stage, steps: stepsOf(read(`stages/${stage.id}.md`).trim(), stage) })) }
      : { prompt: read('prompt.md').trim(), steps: stepsOf(read('prompt.md').trim()) }),
    hasUncommitted: existsSync(path.join(folder, 'uncommitted')),
  }
}
