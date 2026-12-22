// Asks the screenshot service to render a page. The service runs outside this folder.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: 'string', default: '1280' },
    height: { type: 'string', default: '800' },
    press: { type: 'string', multiple: true, default: [] },
  },
})
const folder = '.screenshots'
const id = `${path.parse(positionals[0] ?? 'index').name}-${values.width}-${Date.now()}`
const answer = path.join(folder, `${id}.answer.json`)

mkdirSync(folder, { recursive: true })
const request = { page: positionals[0] ?? 'index.html', width: Number(values.width), height: Number(values.height), press: values.press }
writeFileSync(path.join(folder, `${id}.tmp`), JSON.stringify(request))
renameSync(path.join(folder, `${id}.tmp`), path.join(folder, `${id}.request.json`))

for (let tries = 0; tries < 300 && !existsSync(answer); tries++) await wait(100)
const result = existsSync(answer) ? JSON.parse(readFileSync(answer, 'utf8')) : { error: 'the screenshot service did not answer' }
console.log(result.error ? `No screenshot: ${result.error}` : path.resolve(folder, `${id}.png`))
process.exitCode = result.error ? 1 : 0
