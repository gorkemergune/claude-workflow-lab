import path from 'node:path'
import { measureCoverage, ownTests, runChecks, scoreStage } from '../../../lib/grading.mjs'

export function grade({ project, scratch, artifacts, stage }) {
  const checks = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch, env: { STAGE: String(stage) }, timeout: 90_000 })
  const own = ownTests(project, scratch)
  const coverage = measureCoverage(project, { folders: ['src', '!src/main.mjs'], scratch: path.join(scratch, 'coverage') })
  return scoreStage(
    [
      ...checks,
      { name: `skill: ${stage}: the project's own tests pass, and there are more than the 2 at the start`, passed: own.isOk && own.count > 2 },
      { name: `skill: ${stage}: the tests run at least 85% of the code`, passed: own.isOk && coverage >= 0.85 },
    ],
    stage,
  )
}
