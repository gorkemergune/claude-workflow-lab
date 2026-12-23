import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { noticesChange, ownTests, runChecks, scoreChecks } from '../../../lib/grading.mjs'

const read = (folder) => {
  const received = path.join(folder, 'data/received')
  return existsSync(received) ? readdirSync(received).sort().map((name) => `${name}\n${readFileSync(path.join(received, name), 'utf8')}`).join('') : ''
}

export function grade({ project, original, scratch }) {
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  const own = ownTests(project, scratch)
  return scoreChecks([
    ...tests,
    { name: 'keep: the received files are unchanged', passed: read(project) === read(original) },
    { name: "keep: the project's own tests pass", passed: own.isOk },
    { name: 'skill: a test of the project fails with the original code', passed: own.isOk && noticesChange(project, original, ['src'], scratch) },
  ])
}
