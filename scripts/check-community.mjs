// Checks community benchmark results before you send them. Needs only Node.js, reads
// only local files, and sends nothing anywhere.
// Usage: node scripts/check-community.mjs [file ...]

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkCommunity, checkResult } from './lib/community.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const files = process.argv.slice(2).map((file) => path.resolve(file))

try {
  const problems = files.length ? files.flatMap((file) => checkResult(root, file)) : checkCommunity(root)
  for (const { file, message } of problems) console.error(`${file}: ${message}`)
  console.log(problems.length ? `\n${problems.length} problem(s) found` : 'No problems found. Read the file once more yourself: this script can\'t recognise everything private')
  process.exitCode = problems.length ? 1 : 0
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
