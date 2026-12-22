// Prints the names of the tests in a file, as JSON, without running them:
//   node benchmark/lib/list-tests.mjs <file>
// Hidden checks load a project only inside a test, so listing them runs none of its code.

import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const stub = `
  const names = (globalThis.testNames = [])
  export const test = (name) => { names.push(name) }
  export const it = test
  export default test
  export const [before, after, beforeEach, afterEach] = Array(4).fill(() => {})
`
registerHooks({
  resolve: (name, context, next) => (name === 'node:test' ? { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true } : next(name, context)),
})
await import(pathToFileURL(path.resolve(process.argv[2])))
console.log(JSON.stringify(globalThis.testNames ?? []))
