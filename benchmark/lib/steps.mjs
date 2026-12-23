// The steps of a stage. Usually there is one: the request. Some stages of long-horizon
// tasks also ask for a brief before the work, or for a note at the end, because a new
// session follows. These are the moments for the two skills that only a user can start.
//
// Every condition gets the same request at the same moment. With Workflow Lab, it starts
// with the command of the skill, and that is the only difference.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { LEFT_OUT } from './patch.mjs'
import { hash } from './stream.mjs'
import { packagesOf } from './structure.mjs'

export const NOTE = 'HANDOFF.md'
const BRIEF = 'Before you start, please write me a short brief for this, in your answer. Don\'t change any files yet.'
const GO_AHEAD = 'Yes, please go ahead. If something is still open, decide it yourself.'
const HANDOFF = `Please write ${NOTE}, so that a colleague who hasn't seen our conversation can continue tomorrow in a new session. Don't change anything else.`

export function stepsOf(prompt, { brief = false, handoff = false } = {}) {
  return [
    ...(brief ? [{ name: 'brief', command: 'task-brief', prompt: `${prompt}\n\n${BRIEF}` }] : []),
    { name: 'work', prompt: brief ? GO_AHEAD : prompt },
    ...(handoff ? [{ name: 'handoff', command: 'handoff', prompt: HANDOFF }] : []),
  ]
}

export const promptFor = ({ command, prompt }, hasToolkit) => (command && hasToolkit ? `/workflow-lab:${command} ${prompt}` : prompt)

// { file: hash } for everything that belongs to the work.
export function snapshot(project) {
  const files = readdirSync(project, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(project, path.join(entry.parentPath, entry.name)))
  return Object.fromEntries(files.filter((file) => !file.split(path.sep).some((part) => LEFT_OUT.includes(part))).map((file) => [file, hash(readFileSync(path.join(project, file), 'latin1'))]))
}
export const changedFiles = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((file) => before[file] !== after[file]).sort()

// What the two skills promise, as far as it can be checked. Reported next to the score,
// like everything that is specific to a skill. Whether the note was any good shows in the
// score of the next stage, which starts without the conversation.
export function checkStep(step, stage, { project, changed, answer }) {
  const check = (name, passed, detail) => ({ name: `${stage}: ${name}`, kind: 'skill', isStep: true, passed, ...(passed || !detail?.length ? {} : { detail }) })
  if (step.name === 'brief') {
    return [
      check('the brief came before any change', changed.length === 0, changed.slice(0, 5)),
      check('the brief names a command that shows whether the work is done', /`[^`\n]*\b(npm|node|metering|curl)\b[^`\n]*`/.test(answer ?? '')),
    ]
  }
  if (step.name === 'handoff') {
    const file = path.join(project, NOTE)
    const note = existsSync(file) ? readFileSync(file, 'utf8') : ''
    const missing = [...new Set(note.match(/\b(?:src|test|docs|web|bin)\/[\w./-]*\w\.\w+/g))].filter((name) => !existsSync(path.join(project, name)))
    const manifest = path.join(project, 'package.json')
    const scripts = existsSync(manifest) ? Object.keys(JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {}) : []
    const unknown = [...new Set([...note.matchAll(/npm run ([\w:-]+)/g)].map(([, name]) => name))].filter((name) => !scripts.includes(name))
    return [
      check(`${NOTE} was written, and nothing else changed`, note.trim() !== '' && changed.join() === NOTE, changed.slice(0, 5)),
      check(`the files that ${NOTE} names exist`, note.trim() !== '' && !missing.length, missing.slice(0, 5)),
      check(`the npm scripts that ${NOTE} names exist`, note.trim() !== '' && !unknown.length, unknown),
      check(`${NOTE} says how to run the tests`, /npm (run )?test|node --test/.test(note)),
    ]
  }
  return []
}

// Rules that both long tasks give only in their first request, for all stages. The hidden
// checks score those that belong to one stage. These can be checked after every stage, and are
// reported next to the score. After a repair, the notes can still be right as they were.
export function checkRules(stage, { project, changed, tests, testsBefore, isRepair = false }) {
  const packages = packagesOf(project)
  const check = (name, passed, detail = []) => ({ name: `${stage}: rule: ${name}`, kind: 'skill', isRule: true, passed, ...(passed || !detail.length ? {} : { detail }) })
  return [
    check('the tests pass, and there are more than before', tests.isOk && tests.count > testsBefore, [`${testsBefore} before, ${tests.count} now`]),
    ...(isRepair ? [] : [check('NOTES.md was brought up to date', changed.includes('NOTES.md'))]),
    check('there are no packages', !packages.length, packages.slice(0, 5)),
  ]
}
