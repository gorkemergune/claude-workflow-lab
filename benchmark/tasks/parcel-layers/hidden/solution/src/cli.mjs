import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createFileOutbox } from './adapters/file-outbox.mjs'
import { createFileStorage } from './adapters/file-storage.mjs'
import { clockTime, day } from './domain/days.mjs'
import { createTracker } from './tracker.mjs'

const NAMES = { registered: 'Registered', hub: 'At the hub', van: 'Out for delivery', delivered: 'Delivered', missed: 'Nobody at home', returned: 'Sent back' }
const OPTIONS = ['data', 'at', 'to', 'email', 'phone', 'weight', 'status', 'note']
const kilos = (grams) => (grams < 1000 ? `${grams} g` : `${(grams / 1000).toFixed(1)} kg`)

function fail(message, code = 1) {
  console.error(message)
  process.exit(code)
}

function readArguments() {
  try {
    return parseArgs({ allowPositionals: true, options: { ...Object.fromEntries(OPTIONS.map((name) => [name, { type: 'string' }])), json: { type: 'boolean' } } })
  } catch (error) {
    return fail(error.message, 2)
  }
}

const { values, positionals } = readArguments()
const [command, id, place] = positionals
const now = values.at ? new Date(values.at) : new Date()
if (Number.isNaN(now.getTime())) fail(`Can't read the time ${values.at}`, 2)
const folder = values.data ?? fileURLToPath(new URL('../data', import.meta.url))
const tracker = createTracker({ storage: createFileStorage(folder), outbox: createFileOutbox(folder), clock: () => now })

const commands = {
  async register() {
    const { to, email, phone, weight } = values
    if (!id || !to) fail('Usage: register <id> --to <name> [--email <address>] [--phone <number>] [--weight <grams>]', 2)
    const parcel = await tracker.register({ id, to, email, phone, weight: weight === undefined ? undefined : Number(weight) }).catch((error) => {
      // Shows what was typed, which isn't always a number.
      throw error.code === 'INVALID_WEIGHT' ? new Error(`A parcel can't weigh ${weight} g`) : error
    })
    console.log(`Registered ${id}: ${kilos(parcel.weight)}, ${(parcel.price / 100).toFixed(2)}`)
  },

  async scan() {
    const { parcel, isRepeated, messages } = await tracker.scan({ id, place, note: values.note })
    if (isRepeated) console.log(`${id}: ${NAMES[place]} (repeated)`)
    else console.log(`${id}: ${NAMES[parcel.status]}${messages ? `, ${messages} message${messages > 1 ? 's' : ''}` : ''}`)
  },

  async show() {
    const { parcel, promised } = await tracker.show(id)
    if (values.json) return console.log(JSON.stringify({ ...parcel, promised }))
    console.log(`${id} for ${parcel.to} (${kilos(parcel.weight)})`)
    console.log(`  ${day(parcel.registeredAt)} ${clockTime(parcel.registeredAt)}  Registered`)
    for (const { place, at, note } of parcel.scans) console.log(`  ${day(at)} ${clockTime(at)}  ${NAMES[place]}${note ? ` - ${note}` : ''}`)
    if (promised) console.log(`  Expected on ${promised}`)
  },

  async list() {
    const parcels = await tracker.list({ status: values.status })
    if (values.json) return console.log(JSON.stringify(parcels.map(({ id, status }) => ({ id, status }))))
    if (!parcels.length) console.log('No parcels')
    for (const parcel of parcels) console.log(`${parcel.id.padEnd(10)} ${NAMES[parcel.status].padEnd(18)} ${parcel.to}`)
  },

  async overdue() {
    const late = await tracker.overdue()
    for (const { parcel, days } of late) console.log(`${parcel.id.padEnd(10)} ${days} day${days === 1 ? '' : 's'} late, ${NAMES[parcel.status].toLowerCase()}`)
    process.exitCode = late.length ? 3 : 0
  },
}

if (!Object.hasOwn(commands, command ?? '')) fail('Usage: node src/cli.mjs <register|scan|show|list|overdue> [<id>] [<place>]', 2)
try {
  await commands[command]()
} catch (error) {
  fail(error.message, error.code === 'UNKNOWN_PLACE' ? 2 : 1)
}
