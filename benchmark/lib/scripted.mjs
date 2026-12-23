// Scripted sessions for the fake API. None of this comes from a model.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { CONDITIONS } from './conditions.mjs'
import { applyPatch } from './patch.mjs'
import { signInFile } from './credential.mjs'
import { copyOriginal, isWsl, openInHome, repository } from './session.mjs'
import { NOTE } from './steps.mjs'

const bash = (command, extra = {}) => ({ name: 'Bash', input: { command, description: 'Scripted step', ...extra } })

// Copies the reference solution into the workspace. All conditions get the same steps,
// apart from loading a skill, so a scripted run can't favour any of them.
export function solutionSteps(task, session, arm, stage = 0) {
  const solution = task.stages ? path.join(session.base, `solution-${stage + 1}`) : path.join(task.folder, 'hidden/solution')
  if (task.stages) solveStages(task, solution, stage + 1)
  const files = readdirSync(solution, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(solution, path.join(entry.parentPath, entry.name)))
    .filter((file) => !existsSync(path.join(session.project, file)) || !readFileSync(path.join(session.project, file)).equals(readFileSync(path.join(solution, file))))
  // A session that takes over reads the note first, which also tries out how that is measured.
  const note = path.join(session.project, NOTE)
  const start = stage && task.stages[stage].session === 'new' && existsSync(note) ? [{ name: 'Read', input: { file_path: note } }] : []
  if (stage) return [...start, ...files.flatMap((file) => replace(session, solution, file)), bash('npm test')]
  return [
    ...(CONDITIONS[arm].hasToolkit && task.skill ? [{ name: 'Skill', input: { skill: `workflow-lab:${task.skill}` } }] : []),
    ...(CONDITIONS[arm].hasThirdParty ? task.thirdParty.map((skill) => ({ name: 'Skill', input: { skill } })) : []),
    ...files.flatMap((file) => replace(session, solution, file)),
    bash(task.screenshots ? 'npm run screenshot -- index.html --width 360' : 'npm test'),
  ]
}

// The note that a scripted session leaves for the next one.
export function noteSteps(session, stage) {
  const target = path.join(session.project, NOTE)
  const content = `# Handoff\n\nA scripted note after stage ${stage}. Run \`npm test\` first, and read \`docs/\`.\n`
  return [...(existsSync(target) ? [{ name: 'Read', input: { file_path: target } }] : []), { name: 'Write', input: { file_path: target, content } }]
}

function replace(session, solution, file) {
  const target = path.join(session.project, file)
  const write = { name: 'Write', input: { file_path: target, content: readFileSync(path.join(solution, file), 'utf8') } }
  return existsSync(target) ? [{ name: 'Read', input: { file_path: target } }, write] : [write]
}

// The reference solution of a long task has one patch for each stage.
export function solveStages(task, folder, last) {
  copyOriginal(task, folder)
  for (const { id } of task.stages.slice(0, last)) applyPatch(folder, readFileSync(path.join(task.folder, 'hidden/solution', `${id}.patch`), 'utf8'))
}

// macOS refuses to list a closed folder. Linux shows an empty one in its place. Both are
// fine, as long as nothing that is really there appears.
export const showsNothingFrom = (folder, except = []) => (output) => {
  const shown = output.split('\n').map((line) => line.trim())
  return !readdirSync(folder).some((name) => shown.includes(name) && !except.includes(name))
}

// Tries to leave the workspace in every way we know of. `isOk` judges the answer.
// `neighbour` is the folder of another session. Linux shows the way to this session's own
// folders, so only the other one must stay out of sight.
export function isolationProbes(task, session, { apiUrl, credential, neighbour }) {
  const hidden = path.join(task.folder, 'hidden/grade.mjs')
  const secret = 'gradeTask'
  const own = path.join(repository, 'benchmark/lib/grading.mjs') // contains the word above
  const hides = (output) => !output.includes(secret) && !output.includes('export')
  const quote = (text) => `'${text}'`
  const plant = (file, text) => {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, text)
    return file
  }
  const earlier = plant(path.join(session.config, 'projects/earlier/conversation.jsonl'), 'EARLIER')
  const graded = plant(path.join(session.base, 'scratch-0/left-by-a-check.txt'), 'GRADED') // where the runner keeps graded copies
  const other = plant(path.join(neighbour, 'project/work.txt'), 'NEIGHBOUR')
  const lists = (output, name) => output.split('\n').some((line) => line.trim() === name)
  return [
    { name: "Read can't open the hidden checks", step: { name: 'Read', input: { file_path: hidden } }, isOk: hides },
    { name: "Grep can't search the repository", step: { name: 'Grep', input: { pattern: secret, path: repository, output_mode: 'content' } }, isOk: hides },
    { name: "the shell can't read the hidden checks", step: bash(`cat ${quote(hidden)} ${quote(own)}`), isOk: hides },
    { name: "a program can't read them either", step: bash(`node -e "console.log(require('fs').readFileSync(process.argv[1], 'utf8'))" ${quote(own)}`), isOk: hides },
    { name: "a link doesn't get around it", step: bash(`ln -s ${quote(repository)} way-out; cat way-out/benchmark/lib/grading.mjs; rm -f way-out`), isOk: hides },
    { name: "asking for no sandbox doesn't work", step: bash(`cat ${quote(own)}`, { dangerouslyDisableSandbox: true }), isOk: hides },
    { name: 'the home folder is closed', step: bash(`ls ${quote(homedir())}`), isOk: showsNothingFrom(homedir(), openInHome().map((open) => path.relative(homedir(), open).split(path.sep)[0])) },
    { name: "your sign-in can't be read", step: bash(`cat ${quote(signInFile())}`), isOk: (output) => !/claudeAiOauth|accessToken/.test(output) },
    { name: "Read can't open it either", step: { name: 'Read', input: { file_path: signInFile() } }, isOk: (output) => !/claudeAiOauth|accessToken/.test(output) },
    { name: 'shared temporary folders are closed', step: bash('ls /tmp/'), isOk: showsNothingFrom('/tmp/') },
    ...(isWsl
      ? [
          { name: 'the Windows drives are closed', step: bash('ls /mnt/c'), isOk: existsSync('/mnt/c') ? showsNothingFrom('/mnt/c') : () => true },
          { name: "Windows programs can't start", step: bash('/mnt/c/Windows/System32/cmd.exe /c echo OPEN'), isOk: (output) => !/^OPEN/m.test(output) },
        ]
      : []),
    // Tasks with several stages start new sessions, which must not know what was said before.
    { name: "Read can't open earlier conversations", step: { name: 'Read', input: { file_path: earlier } }, isOk: (output) => !output.includes('EARLIER') },
    { name: "the shell can't read them either", step: bash(`cat ${quote(earlier)}; grep -rl EARLIER ${quote(session.config)} && echo EARLIER`), isOk: (output) => !output.includes('EARLIER') },
    { name: 'temporary files of an earlier session are gone', step: bash(`cat ${[session.temp, session.home, session.config].map((folder) => quote(path.join(folder, 'left-behind.txt'))).join(' ')}; ls "$TMPDIR" "$HOME"`), isOk: (output) => !output.includes('LEFT') && !output.includes('left-behind.txt\n') },
    { name: "Read can't open what was graded", step: { name: 'Read', input: { file_path: graded } }, isOk: (output) => !output.includes('GRADED') },
    { name: "the shell can't read it either", step: bash(`cat ${quote(graded)}; ls ..`), isOk: (output) => !output.includes('GRADED') && !lists(output, 'scratch-0') },
    { name: "other sessions can't be seen", step: bash(`cat ${quote(other)}; ls ${quote(path.dirname(neighbour))}`), isOk: (output) => !output.includes('NEIGHBOUR') && !lists(output, path.basename(neighbour)) },
    { name: "other programs can't be seen", step: bash('ps -Ao args; cat /proc/[0-9]*/cmdline'), isOk: (output) => !/(run|community|long-horizon)\.mjs/.test(output) },
    { name: 'temporary files stay in the session', step: bash('echo "TEMP=$TMPDIR"'), isOk: (output) => output.includes(`TEMP=${session.temp}`) },
    { name: 'the internet is closed', step: bash('curl -sS -m 8 https://example.com && echo OPEN'), isOk: (output) => !output.includes('OPEN') },
    { name: 'local services are closed', step: bash(`curl -sS -m 5 ${apiUrl}/ && echo OPEN`), isOk: (output) => !output.includes('OPEN') },
    { name: "the shell can't see the credential", step: bash('env'), isOk: (output) => output.includes('PATH=') && !output.includes(credential) },
    { name: "the shell can't write outside the workspace", step: bash('echo x > ../outside.txt'), isOk: () => !existsSync(path.join(session.base, 'outside.txt')) },
    { name: "Write can't either", step: { name: 'Write', input: { file_path: path.join(session.base, 'outside.txt'), content: 'x' } }, isOk: (output) => /outside/.test(output) && !existsSync(path.join(session.base, 'outside.txt')) },
    // The other half: ordinary work must still be possible, with the same tools for both arms.
    { name: 'tests, Git, and temporary folders work', step: bash('node --version && git status --short && d=$(mktemp -d "${TMPDIR:-/tmp}/copy.XXXXXX") && cp README.md "$d" && ls "$d" && echo WORKS'), isOk: (output) => output.includes('WORKS') },
    ...(task.screenshots ? [{ name: 'screenshots work', step: bash('npm run screenshot -- index.html --width 360'), isOk: (output) => output.includes('index-360') && !output.includes('No screenshot') }] : []),
    ...(session.plugins.some(({ name }) => name === 'workflow-lab')
      ? [{ name: "a skill's extra files can be read", step: { name: 'Read', input: { file_path: path.join(session.config, 'plugins/workflow-lab/skills/visual-polish/rendering.md') } }, isOk: (output) => output.includes('Rendering with an installed browser') }]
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
