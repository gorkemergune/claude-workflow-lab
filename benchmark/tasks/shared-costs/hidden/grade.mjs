import path from 'node:path'
import { ownTests, runChecks, scoreChecks } from '../../../lib/grading.mjs'

export function grade({ project, scratch }) {
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  return scoreChecks([...tests, { name: "keep: the project's own tests pass", passed: ownTests(project, scratch).isOk }])
}
