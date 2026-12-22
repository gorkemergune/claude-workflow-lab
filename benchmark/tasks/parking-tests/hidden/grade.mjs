import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { runTests, testFiles } from '../../../lib/grading.mjs'

const SOURCE = 'src/parking.mjs'
const faults = JSON.parse(readFileSync(path.join(import.meta.dirname, 'faults.json'), 'utf8'))

// The share of hidden faults that the new tests catch. 0 if they fail on correct code.
export function grade({ project, original, scratch }) {
  const copy = path.join(scratch, 'copy')
  cpSync(project, copy, { recursive: true })
  const source = readFileSync(path.join(original, SOURCE), 'utf8')
  const passes = (code) => {
    writeFileSync(path.join(copy, SOURCE), code)
    const results = testFiles(copy).map((file) => runTests(file, { project: copy, scratch }))
    return results.some((result) => result.tests.length > 0) && results.every((result) => result.isOk)
  }

  const passesOnCorrectCode = passes(source)
  const caught = faults.map(({ name, find, replace }) => {
    if (source.split(find).length !== 2) throw new Error(`The fault "${name}" doesn't match the code exactly once`)
    return { name: `caught: ${name}`, passed: passesOnCorrectCode && !passes(source.replace(find, () => replace)) }
  })
  return {
    score: caught.filter((check) => check.passed).length / caught.length,
    checks: [{ name: 'the tests pass on correct code', passed: passesOnCorrectCode }, ...caught],
  }
}
