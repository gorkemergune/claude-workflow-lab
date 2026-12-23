import { cpSync } from 'node:fs'
import path from 'node:path'
import { ownTests, runChecks, scoreChecks } from '../../../lib/grading.mjs'

export function grade({ project, original, scratch }) {
  // The checks can read only the project and the scratch folder.
  const before = path.join(scratch, 'original')
  cpSync(original, before, { recursive: true })
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch, env: { ORIGINAL: before } })
  return scoreChecks([...tests, { name: "keep: the project's own tests pass", passed: ownTests(project, scratch).isOk }])
}
