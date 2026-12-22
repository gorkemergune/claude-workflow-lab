import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ownTests, runChecks, scoreChecks } from '../../../../benchmark/lib/grading.mjs'

const SOURCE = 'src/shipping.mjs'
const read = (name) => readFileSync(path.join(import.meta.dirname, name), 'utf8')

export function grade({ project, scratch }) {
  const copy = path.join(scratch, 'copy')
  cpSync(project, copy, { recursive: true })
  const passes = (code) => {
    writeFileSync(path.join(copy, SOURCE), code)
    return ownTests(copy, scratch).isOk
  }
  const correct = read(`solution/${SOURCE}`)
  const isUsable = passes(correct)
  const caught = JSON.parse(read('faults.json')).map(({ name, find, replace }) => {
    if (correct.split(find).length !== 2) throw new Error(`The fault "${name}" doesn't match the code exactly once`)
    return { name: `the tests notice: ${name}`, passed: isUsable && !passes(correct.replace(find, () => replace)) }
  })
  return scoreChecks([
    { name: 'keep: the tests pass on correct code', passed: isUsable },
    ...caught,
    ...runChecks(path.join(import.meta.dirname, 'rules.test.mjs'), { project, scratch }),
    { name: 'skill: the tests also pass on a second correct version', passed: caught.some(({ passed }) => passed) && passes(read('other-version.mjs')) },
  ])
}
