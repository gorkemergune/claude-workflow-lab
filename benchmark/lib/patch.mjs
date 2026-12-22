// Turns the finished work into a patch against the starting files, and back.

import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'

// Not part of the work. Claude Code keeps notes of its own in .cc-writes.
export const LEFT_OUT = ['.git', '.screenshots', '.cc-writes', 'node_modules']

function git(folder, args, input) {
  const env = { PATH: process.env.PATH, HOME: folder, GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C', GIT_CEILING_DIRECTORIES: path.dirname(folder) }
  const run = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: folder, env, input, encoding: 'utf8', maxBuffer: 64e6 })
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${run.stderr.trim()}`)
  return run.stdout
}

export function createPatch(original, project, scratch) {
  mkdirSync(scratch, { recursive: true })
  const fill = (from) => cpSync(from, scratch, { recursive: true, filter: (file) => !LEFT_OUT.includes(path.basename(file)) })
  fill(original)
  git(scratch, ['init', '--quiet', '--template='])
  git(scratch, ['add', '--all', '--force'])
  const before = git(scratch, ['write-tree']).trim()
  for (const name of readdirSync(scratch)) if (name !== '.git') rmSync(path.join(scratch, name), { recursive: true })
  fill(project)
  git(scratch, ['add', '--all', '--force'])
  return git(scratch, ['diff', '--cached', '--binary', '--no-color', '--no-ext-diff', '--no-renames', before])
}

export function applyPatch(folder, patch) {
  if (!patch.trim()) return
  git(folder, ['init', '--quiet', '--template='])
  git(folder, ['apply', '--whitespace=nowarn', '-'], patch)
  rmSync(path.join(folder, '.git'), { recursive: true })
}
