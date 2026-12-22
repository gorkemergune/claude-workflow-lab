import path from 'node:path'
import { runChecks, scoreChecks } from '../../../../benchmark/lib/grading.mjs'

export const grade = ({ project, scratch }) => scoreChecks(runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch }))
