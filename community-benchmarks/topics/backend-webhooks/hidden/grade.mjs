import path from 'node:path'
import { measureCoverage, ownTests, runChecks, scoreChecks } from '../../../../benchmark/lib/grading.mjs'

export function grade({ project, scratch }) {
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  const coverage = measureCoverage(project, { folders: ['src', '!src/server.mjs'], scratch: path.join(scratch, 'coverage') })
  return scoreChecks([
    ...tests,
    { name: "keep: the project's own tests pass", passed: ownTests(project, scratch).isOk },
    { name: 'skill: the tests run at least 90% of the code', passed: coverage !== null && coverage >= 0.9 },
  ])
}
