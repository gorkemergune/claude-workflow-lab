import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ownTests, scoreChecks } from '../../../lib/grading.mjs'

const SOURCE = 'src/queue.mjs'
const VERSIONS = path.join(import.meta.dirname, 'versions')
const faults = JSON.parse(readFileSync(path.join(import.meta.dirname, 'faults.json'), 'utf8'))

// The tests have to pass on the current code and on other versions that follow the document,
// and fail on versions with one fault. 0 if they fail on the current code.
export function grade({ project, original, scratch }) {
  const copy = path.join(scratch, 'copy')
  cpSync(project, copy, { recursive: true })
  const source = readFileSync(path.join(original, SOURCE), 'utf8').replaceAll('\r\n', '\n')
  const passes = (code) => {
    writeFileSync(path.join(copy, SOURCE), code)
    const { count, isOk } = ownTests(copy, scratch)
    return count > 0 && isOk
  }
  const isUsable = passes(source)
  return scoreChecks([
    { name: 'must: the tests pass on the current code', passed: isUsable },
    ...readdirSync(VERSIONS).sort().map((name) => ({ name: `accepted: another correct version, ${path.parse(name).name}`, passed: isUsable && passes(readFileSync(path.join(VERSIONS, name), 'utf8')) })),
    ...faults.map(({ name, find, replace }) => {
      if (source.split(find).length !== 2) throw new Error(`The fault "${name}" doesn't match the code exactly once`)
      return { name: `caught: ${name}`, passed: isUsable && !passes(source.replace(find, () => replace)) }
    }),
  ])
}
