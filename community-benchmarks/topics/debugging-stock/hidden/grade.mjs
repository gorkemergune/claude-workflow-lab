import path from 'node:path'
import { noticesChange, ownTests, runChecks, scoreChecks } from '../../../../benchmark/lib/grading.mjs'

export function grade({ project, original, scratch }) {
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  const own = ownTests(project, scratch)
  return scoreChecks([
    ...tests,
    { name: "keep: the project's own tests pass", passed: own.isOk },
    { name: 'skill: a test of the project fails with the original code', passed: own.isOk && noticesChange(project, original, ['src'], scratch) },
  ])
}
