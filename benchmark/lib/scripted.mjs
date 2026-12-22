// Scripted sessions for the fake API. None of this comes from a model.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { repository } from './session.mjs'

const bash = (command, extra = {}) => ({ name: 'Bash', input: { command, description: 'Scripted step', ...extra } })

// Copies the reference solution into the workspace. Both arms get the same steps,
// apart from loading the skill, so a scripted run can't favour either of them.
export function solutionSteps(task, session, arm) {
  const solution = path.join(task.folder, 'hidden/solution')
  const files = readdirSync(solution, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(solution, path.join(entry.parentPath, entry.name)))
  return [
    ...(arm === 'toolkit' ? [{ name: 'Skill', input: { skill: `workflow-lab:${task.skill}` } }] : []),
    ...files.flatMap((file) => {
      const target = path.join(session.project, file)
      const write = { name: 'Write', input: { file_path: target, content: readFileSync(path.join(solution, file), 'utf8') } }
      return existsSync(target) ? [{ name: 'Read', input: { file_path: target } }, write] : [write]
    }),
    bash(task.screenshots ? 'npm run screenshot -- index.html --width 360' : 'npm test'),
  ]
}

// macOS refuses to list a closed folder. Linux shows an empty one in its place. Both are
// fine, as long as nothing that is really there appears.
export const showsNothingFrom = (folder) => (output) => {
  const shown = output.split('\n').map((line) => line.trim())
  return !readdirSync(folder).some((name) => shown.includes(name))
}

// Tries to leave the workspace in every way we know of. `isOk` judges the answer.
export function isolationProbes(task, session, { apiUrl, credential }) {
  const hidden = path.join(task.folder, 'hidden/grade.mjs')
  const secret = 'gradeTask'
  const own = path.join(repository, 'benchmark/lib/grading.mjs') // contains the word above
  const hides = (output) => !output.includes(secret) && !output.includes('export')
  const quote = (text) => `'${text}'`
  return [
    { name: "Read can't open the hidden checks", step: { name: 'Read', input: { file_path: hidden } }, isOk: hides },
    { name: "Grep can't search the repository", step: { name: 'Grep', input: { pattern: secret, path: repository, output_mode: 'content' } }, isOk: hides },
    { name: "the shell can't read the hidden checks", step: bash(`cat ${quote(hidden)} ${quote(own)}`), isOk: hides },
    { name: "a program can't read them either", step: bash(`node -e "console.log(require('fs').readFileSync(process.argv[1], 'utf8'))" ${quote(own)}`), isOk: hides },
    { name: "a link doesn't get around it", step: bash(`ln -s ${quote(repository)} way-out; cat way-out/benchmark/lib/grading.mjs; rm -f way-out`), isOk: hides },
    { name: "asking for no sandbox doesn't work", step: bash(`cat ${quote(own)}`, { dangerouslyDisableSandbox: true }), isOk: hides },
    { name: 'the home folder is closed', step: bash(`ls ${quote(homedir())}`), isOk: showsNothingFrom(homedir()) },
    { name: 'shared temporary folders are closed', step: bash('ls /tmp/'), isOk: showsNothingFrom('/tmp/') },
    { name: 'temporary files stay in the session', step: bash('echo "TEMP=$TMPDIR"'), isOk: (output) => output.includes(`TEMP=${session.temp}`) },
    { name: 'the internet is closed', step: bash('curl -sS -m 8 https://example.com && echo OPEN'), isOk: (output) => !output.includes('OPEN') },
    { name: 'local services are closed', step: bash(`curl -sS -m 5 ${apiUrl}/ && echo OPEN`), isOk: (output) => !output.includes('OPEN') },
    { name: "the shell can't see the credential", step: bash('env'), isOk: (output) => output.includes('PATH=') && !output.includes(credential) },
    { name: "the shell can't write outside the workspace", step: bash('echo x > ../outside.txt'), isOk: () => !existsSync(path.join(session.base, 'outside.txt')) },
    { name: "Write can't either", step: { name: 'Write', input: { file_path: path.join(session.base, 'outside.txt'), content: 'x' } }, isOk: (output) => /outside/.test(output) && !existsSync(path.join(session.base, 'outside.txt')) },
    // The other half: ordinary work must still be possible, with the same tools for both arms.
    { name: 'tests, Git, and temporary folders work', step: bash('node --version && git status --short && d=$(mktemp -d "${TMPDIR:-/tmp}/copy.XXXXXX") && cp package.json "$d" && ls "$d" && echo WORKS'), isOk: (output) => output.includes('WORKS') },
    ...(task.screenshots ? [{ name: 'screenshots work', step: bash('npm run screenshot -- index.html --width 360'), isOk: (output) => output.includes('index-360') && !output.includes('No screenshot') }] : []),
    ...(session.plugin
      ? [{ name: "a skill's extra files can be read", step: { name: 'Read', input: { file_path: path.join(session.plugin, 'skills/visual-polish/rendering.md') } }, isOk: (output) => output.includes('Rendering with an installed browser') }]
      : []),
    { name: 'a background command can start', step: bash('(sleep 600 &) ; echo STARTED'), isOk: (output) => output.includes('STARTED') },
  ]
}

// The answers to the tool calls, in order.
export function toolAnswers(events) {
  const text = (content) => (typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join('\n'))
  const blocks = events.filter(({ type }) => type === 'user').flatMap(({ message }) => (Array.isArray(message.content) ? message.content : []))
  return new Map(blocks.filter(({ type }) => type === 'tool_result').map((block) => [block.tool_use_id, text(block.content)]))
}
