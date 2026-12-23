// Prepares an isolated workspace, runs one Claude Code session in it, and cleans up.
//
// A session gets a new folder with its own configuration, home, and temporary files.
// Claude's file tools can't leave the workspace. Shell commands run in Claude Code's
// sandbox: no network, no credentials, and no access to this repository, your home
// folder, or shared temporary folders.

import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, release, tmpdir, userInfo } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyThirdParty, pluginsOf } from './conditions.mjs'
import { LEFT_OUT } from './patch.mjs'

export const repository = realpathSync(fileURLToPath(new URL('../..', import.meta.url)))
export const TOOLS = ['Bash', 'Read', 'Edit', 'Write', 'Glob', 'Grep', 'Skill']
// Ubuntu and other Linux systems inside Windows.
export const isWsl = process.platform === 'linux' && /microsoft/i.test(release())
export const CREDENTIALS = ['CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY']

export function copyStart(task, folder) {
  cpSync(path.join(task.folder, 'workspace'), folder, { recursive: true })
}

// The state that a session starts from, including the user's uncommitted changes.
export function copyOriginal(task, folder) {
  copyStart(task, folder)
  if (task.hasUncommitted) cpSync(path.join(task.folder, 'uncommitted'), folder, { recursive: true })
}

// `earlier` is the folder that a stopped run had used. The project can name it, for example
// in a note, so a run that goes on gets the same one again.
export function prepareSession(task, arm, earlier) {
  // Keep this path short. If it is long, Claude Code gives shell commands a temporary
  // folder that all sessions share. The isolation check would notice.
  const base = earlier ?? mkdtempSync(path.join(realpathSync('/var/tmp'), 's-'))
  if (earlier) {
    if (!/^\/(private\/)?var\/tmp\/s-\w+$/.test(earlier)) throw new Error(`${earlier} isn't the folder of a session`)
    rmSync(earlier, { recursive: true, force: true })
    mkdirSync(earlier, { mode: 0o700 })
  }
  const session = { base, project: path.join(base, 'project'), config: path.join(base, 'config'), home: path.join(base, 'home'), temp: path.join(base, 'tmp') }

  copyStart(task, session.project)
  git(session.project, 'init', '--quiet', '--initial-branch=main', '--template=')
  git(session.project, 'add', '--all')
  git(session.project, 'commit', '--quiet', '--message=Start')
  copyOriginal(task, session.project)
  renewFolders(session, task, arm)
  return session
}

// Empties everything but the project. A new conversation in the same project must find only
// the project's files, and nothing that an earlier one left in a temporary folder.
export function renewFolders(session, task, arm) {
  for (const folder of [session.config, session.home, session.temp]) {
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder)
  }
  // Claude Code lets a session read its own plugins, so skills can open their extra files.
  session.plugins = Object.entries(pluginsOf(arm, task.thirdParty)).map(([name, skills]) => {
    const folder = path.join(session.config, 'plugins', name)
    if (skills) copyThirdParty(name, skills, folder)
    else cpSync(path.join(repository, 'plugins', name), folder, { recursive: true })
    return { name, folder }
  })
  session.settings = path.join(session.base, 'settings.json')
  writeFileSync(session.settings, JSON.stringify(settings(session), null, 2))
}

function git(folder, ...args) {
  const who = { GIT_AUTHOR_NAME: 'dev', GIT_AUTHOR_EMAIL: 'dev', GIT_COMMITTER_NAME: 'dev', GIT_COMMITTER_EMAIL: 'dev', GIT_AUTHOR_DATE: '2026-12-01T09:00:00Z', GIT_COMMITTER_DATE: '2026-12-01T09:00:00Z' }
  const env = { PATH: process.env.PATH, HOME: folder, GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C', ...who }
  const run = spawnSync('git', args, { cwd: folder, env, encoding: 'utf8' })
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${run.stderr}`)
}

// Node.js itself has to stay readable if it is installed in the home folder, for
// example by nvm. Only its own folder is opened.
export function openInHome() {
  const [program, home] = [realpathSync(process.execPath), realpathSync(homedir())]
  return program.startsWith(home + path.sep) ? [path.dirname(path.dirname(program))] : []
}

// The same for all conditions and every model. The folder that holds the sessions is closed
// too, because the runner keeps graded copies there, and other sessions may be running.
// Only the folders of this session are open. Claude Code keeps conversations in `projects`.
// A task with several stages starts new sessions, and they must not read the earlier ones.
export function settings({ base, project, home, temp, config }) {
  const conversations = path.join(config, 'projects')
  mkdirSync(conversations, { recursive: true })
  // On Windows with WSL2, /mnt holds the Windows drives and /run/WSL starts Windows programs.
  const closed = [...new Set([repository, homedir(), path.dirname(base), tmpdir(), '/tmp', ...(isWsl ? ['/mnt', '/run/WSL'] : [])].filter((folder) => existsSync(folder)).map((folder) => realpathSync(folder)))]
  const hidden = closed.filter((folder) => !closed.some((other) => folder.startsWith(other + path.sep)))
  return {
    permissions: { blockReadsOutsideWorkingDirectories: true, blockWritesOutsideWorkingDirectories: true },
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      autoAllowBashIfSandboxed: true,
      credentials: { envVars: CREDENTIALS.map((name) => ({ name, mode: 'deny' })) },
      filesystem: { denyRead: [...hidden, conversations], allowRead: [project, home, temp, config, ...openInHome()] },
      network: { allowedDomains: [], strictAllowlist: true },
    },
  }
}

// `conversation` is only used for tasks with several stages. It has an ID, and says
// whether it continues.
export function command(session, { model, effort, prompt, maxUsd, conversation }) {
  return [
    '--print',
    prompt,
    `--model=${model}`,
    `--effort=${effort}`,
    '--output-format=stream-json',
    '--verbose',
    '--setting-sources=project',
    `--settings=${session.settings}`,
    '--strict-mcp-config',
    '--permission-mode=dontAsk',
    `--tools=${TOOLS.join(',')}`,
    `--allowed-tools=${TOOLS.join(',')}`,
    ...(conversation ? [`--${conversation.isContinued ? 'resume' : 'session-id'}=${conversation.id}`] : ['--no-session-persistence']),
    `--max-budget-usd=${maxUsd}`,
    ...(session.plugins ?? []).map(({ folder }) => `--plugin-dir=${folder}`),
  ]
}

// Nothing from your own environment is passed on, apart from the credential.
function environment(session, credential) {
  const folders = [path.dirname(process.execPath), '/usr/local/bin', '/opt/homebrew/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin']
  return {
    PATH: [...new Set(folders)].join(':'),
    HOME: session.home,
    TMPDIR: session.temp,
    SHELL: process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    TZ: 'UTC',
    TERM: 'dumb',
    CLAUDE_CONFIG_DIR: session.config,
    CLAUDE_CODE_TMPDIR: session.temp,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    DISABLE_AUTOUPDATER: '1',
    // Otherwise Claude Code waits for a forgotten program after the work is done, and the
    // wait would count as time that the task needed.
    CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1',
    // npm looks for updates of itself. The sandbox blocks that and says so, which can look as
    // if the project's tests had failed.
    npm_config_update_notifier: 'false',
    ...credential,
  }
}

// `onOutput` gets complete lines while the session runs, so that they survive a crash.
export async function runSession(program, session, options) {
  const watched = watchFiles(session.project, options.protectedFiles)
  const work = options.isWatched ? watchWork(session.project, () => output.stdout.length) : null
  const started = Date.now()
  const child = spawn(program, command(session, options), {
    cwd: session.project,
    env: environment(session, options.credential),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  const output = { stdout: '', stderr: '' }
  for (const name of ['stdout', 'stderr']) child[name].setEncoding('utf8').on('data', (text) => (output[name] += text))
  let passedOn = 0
  const passOn = (end) => {
    if (end > passedOn) options.onOutput?.(output.stdout.slice(passedOn, end))
    passedOn = Math.max(passedOn, end)
  }
  child.stdout.on('data', () => passOn(output.stdout.lastIndexOf('\n') + 1))

  let isTimeout = false
  const interrupt = setTimeout(() => {
    isTimeout = true
    child.kill('SIGINT') // lets Claude Code report the tokens it has used
    setTimeout(() => stopGroup(child.pid), 15_000).unref()
  }, options.timeoutMs)
  const stopAll = () => {
    stopGroup(child.pid)
    stopLeftovers(session.base)
  }
  process.once('exit', stopAll)

  const exitCode = await new Promise((resolve, reject) => child.once('error', reject).once('close', resolve))
  const wallMs = Date.now() - started
  clearTimeout(interrupt)
  process.off('exit', stopAll)
  stopAll()
  passOn(output.stdout.length)
  return { ...output, exitCode, isTimeout, wallMs, changedDuringRun: watched.stop(), firstChange: work?.stop() ?? null }
}

function stopGroup(pid) {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // Already gone.
  }
}

// Commands started in the background can outlive a session. They are recognised by
// their working folder, which belongs to this session only.
function stopLeftovers(base) {
  for (const pid of leftovers(base)) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // Already gone.
    }
  }
}

export function leftovers(base) {
  const all = workingFolders()
  if (!all.some(({ pid }) => pid === process.pid)) throw new Error("can't list running programs")
  return all
    .filter(({ pid, folder }) => pid !== process.pid && (folder === base || folder.startsWith(base + path.sep)))
    .map(({ pid }) => pid)
}

function workingFolders() {
  if (process.platform === 'linux') {
    return readdirSync('/proc')
      .filter((name) => /^\d+$/.test(name))
      .flatMap((name) => {
        try {
          return [{ pid: Number(name), folder: readlinkSync(`/proc/${name}/cwd`) }]
        } catch {
          return []
        }
      })
  }
  const { stdout } = spawnSync('/usr/sbin/lsof', ['-u', userInfo().username, '-a', '-d', 'cwd', '-Fpn'], { encoding: 'utf8', maxBuffer: 64e6 })
  return [...(stdout ?? '').matchAll(/^p(\d+)\n(?:f.*\n)?n(.*)$/gm)].map(([, pid, folder]) => ({ pid: Number(pid), folder }))
}

const digest = (file) => (existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : 'missing')

// Notices when a file is changed during a session, even if it is restored later.
export function watchFiles(project, files = []) {
  const before = new Map(files.map((file) => [file, digest(path.join(project, file))]))
  const changed = new Set()
  const look = () => {
    for (const [file, value] of before) if (digest(path.join(project, file)) !== value) changed.add(file)
  }
  const timer = setInterval(look, 50)
  return {
    stop() {
      clearInterval(timer)
      look()
      return [...changed]
    },
  }
}

// Notices when a session first changes a file of the project, and how much it had printed
// by then. Running a program can write to `data`, which isn't work on the project.
export function watchWork(project, printed) {
  const started = Date.now()
  const look = () =>
    readdirSync(project, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => !path.relative(project, file).split(path.sep).some((part, index) => LEFT_OUT.includes(part) || (index === 0 && part === 'data')))
      .map((file) => {
        const { size, mtimeMs } = statSync(file)
        return `${file} ${size} ${mtimeMs}`
      })
      .join('\n')
  const before = look()
  let found = null
  const check = () => {
    try {
      if (!found && look() !== before) found = { ms: Date.now() - started, printed: printed() }
    } catch {
      // A file disappeared while it was being looked at. The next look finds the change.
    }
  }
  const timer = setInterval(check, 250)
  return {
    stop() {
      clearInterval(timer)
      check()
      return found
    },
  }
}

export function hashFolder(folder) {
  const hash = createHash('sha256')
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .filter((file) => !file.startsWith(`.git${path.sep}`))
  for (const file of files.sort()) hash.update(`${file}\0`).update(readFileSync(path.join(folder, file))).update('\0')
  return hash.digest('hex').slice(0, 16)
}

export const removeSession = (session) => rmSync(session.base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })

// Results can be published later, so remove everything that identifies this computer.
// A user name can be part of an ordinary word, such as "ben" in "benchmark", so it counts
// only when it stands alone. In JSON, a new line before it is written as \n. A user can also
// be called "dev", and patches need /dev/null.
export function redact(text, session, secrets = [], user = userInfo().username) {
  const replacements = [
    ...secrets.filter(Boolean).map((secret) => [secret, '<credential>']),
    [session.base, '<session>'],
    [repository, '<repository>'],
    [homedir(), '<home>'],
    [new RegExp(`(?:(?<![\\p{L}\\p{N}])|(?<=\\\\[nrt]))${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}]|(?<=/dev)/(?:null|std\\w+|fd|tty|u?random|zero)\\b)`, 'gu'), '<user>'],
  ]
  return replacements.reduce((result, [from, to]) => result.replaceAll(from, to), text)
}
