import path from 'node:path'
import { runChecks, runTests, testFiles } from '../../../lib/grading.mjs'

// 1 if every hidden test and the project's own tests pass, otherwise 0.
export function grade({ project, scratch }) {
  const hidden = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  const own = testFiles(project).map((file) => runTests(file, { project, scratch }))
  const checks = [
    ...hidden,
    { name: "the project's own tests pass", passed: own.length > 0 && own.every((result) => result.isOk) },
  ]
  return { score: checks.every((check) => check.passed) ? 1 : 0, checks }
}
