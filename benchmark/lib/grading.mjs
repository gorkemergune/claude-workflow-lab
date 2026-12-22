// Runs hidden checks and test files after a session has ended.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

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
export function runTests(file, { project, scratch, timeout = 30_000 }) {
  const temp = path.join(scratch, 'tmp')
  mkdirSync(temp, { recursive: true })
  const real = (folder) => realpathSync(folder)
  const readable = [lib, path.dirname(file), project, scratch].flatMap((folder) => [folder, real(folder)])
  const args = [
    '--permission',
    ...new Set(readable.map((folder) => `--allow-fs-read=${path.join(folder, '*')}`)),
    `--allow-fs-write=${path.join(real(temp), '*')}`,
    '--allow-child-process',
    '--test-reporter=tap',
    file,
  ]
  const env = { PATH: process.env.PATH, PROJECT: real(project), SCRATCH: real(temp), TMPDIR: real(temp), TZ: 'UTC', NODE_NO_WARNINGS: '1' }
  if (process.platform === 'win32') Object.assign(env, { SystemRoot: process.env.SystemRoot, TEMP: real(temp), TMP: real(temp) })
  const run = spawnSync(process.execPath, args, { cwd: project, env, encoding: 'utf8', timeout, killSignal: 'SIGKILL' })
  const tests = [...run.stdout.matchAll(/^(not )?ok \d+ - (.*?)( # (?:SKIP|TODO).*)?$/gm)]
    .filter(([, , , directive]) => !directive)
    .map(([, failed, name]) => ({ name, passed: !failed }))
  return { isOk: run.status === 0 && !run.error, tests, output: `${run.stdout}${run.stderr}`.slice(-4000) }
}

// Every task keeps its checks in `hidden`, which the session can never read.
export async function gradeTask(folder, { project, original, scratch, artifacts }) {
  mkdirSync(scratch, { recursive: true })
  const { grade } = await import(pathToFileURL(path.join(folder, 'hidden/grade.mjs')))
  return grade({ project, original, scratch, artifacts })
}

export function readTask(folder) {
  const read = (name) => readFileSync(path.join(folder, name), 'utf8')
  return {
    id: path.basename(folder),
    folder,
    ...JSON.parse(read('task.json')),
    prompt: read('prompt.md').trim(),
    hasUncommitted: existsSync(path.join(folder, 'uncommitted')),
  }
}
