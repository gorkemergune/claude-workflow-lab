import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { formatStatement } from './format.mjs'
import { readEvents } from './received.mjs'
import { createSnapshot, readSnapshots, writeSnapshots } from './snapshots.mjs'
import { createStatements } from './statement.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { json: { type: 'boolean' }, card: { type: 'string' }, data: { type: 'string' } },
})
const [command, month] = positionals
if (!['statement', 'snapshot'].includes(command) || !/^\d{4}-\d{2}$/.test(month ?? '')) {
  console.error('Usage: node src/cli.mjs <statement|snapshot> <YYYY-MM> [--card <card>] [--json] [--data <folder>]')
  process.exit(2)
}

const folder = values.data ?? fileURLToPath(new URL('../data', import.meta.url))
const events = readEvents(path.join(folder, 'received'))
const snapshots = readSnapshots(folder)

if (command === 'snapshot') {
  writeSnapshots(folder, { ...snapshots, [month]: createSnapshot(events, month) })
  console.log(`Saved the opening balances of ${month}`)
} else {
  const statements = createStatements(events, month, snapshots[month]).filter(({ card }) => !values.card || card === values.card)
  console.log(values.json ? JSON.stringify(statements, null, 2) : statements.map((statement) => formatStatement(statement, month)).join('\n\n'))
}
