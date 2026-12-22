// Checks this repository's own rules. Needs only Node.js.
// Usage: node scripts/check.mjs [folder]

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkRepository } from './lib/rules.mjs'

const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)))
const problems = checkRepository(root)

for (const { file, message } of problems) console.error(`${file}: ${message}`)
console.log(problems.length ? `\n${problems.length} problem(s) found` : 'All repository checks passed')
process.exitCode = problems.length ? 1 : 0
