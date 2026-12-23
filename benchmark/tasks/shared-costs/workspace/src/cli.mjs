import { readFileSync } from 'node:fs'
import { euros, formatParty } from './format.mjs'
import { createSettlement } from './settlement.mjs'

const year = Number(process.argv[2])
const building = JSON.parse(readFileSync(new URL('../data/building.json', import.meta.url), 'utf8'))
if (!building.years[year]) {
  console.error(`Usage: node src/cli.mjs <year>. There are costs for ${Object.keys(building.years).join(', ')}`)
  process.exit(2)
}
const { parties, landlord } = createSettlement(building, year)
console.log([...parties.map(formatParty), `Paid by the landlord: ${euros(landlord.total)}`].join('\n\n'))
