import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const HOUR = 60 * 60 * 1000
const STEPS = ['registered', 'hub', 'van', 'delivered']
const NAMES = { registered: 'Registered', hub: 'At the hub', van: 'Out for delivery', delivered: 'Delivered', missed: 'Nobody at home', returned: 'Sent back' }

let values, positionals
try {
  ;({ values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      data: { type: 'string' }, at: { type: 'string' }, to: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' },
      weight: { type: 'string' }, status: { type: 'string' }, note: { type: 'string' }, json: { type: 'boolean' },
    },
  }))
} catch (error) {
  console.error(error.message)
  process.exit(2)
}
const [command, id, place] = positionals
const folder = values.data ?? fileURLToPath(new URL('../data', import.meta.url))
const now = values.at ? new Date(values.at) : new Date()
if (Number.isNaN(now.getTime())) {
  console.error(`Can't read the time ${values.at}`)
  process.exit(2)
}

const file = path.join(folder, 'parcels.json')
const parcels = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
function save() {
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, JSON.stringify(parcels, null, 1))
}
function send(parcel, text) {
  const messages = []
  if (parcel.email) messages.push({ by: 'email', to: parcel.email, subject: `Parcel ${parcel.id}`, text })
  // Text messages cost money, so they are short and only for what matters.
  if (parcel.phone && ['van', 'missed', 'returned'].includes(parcel.status)) messages.push({ by: 'sms', to: parcel.phone.replace(/[^+\d]/g, ''), text: text.length > 70 ? `${text.slice(0, 67)}...` : text })
  for (const message of messages) appendFileSync(path.join(folder, 'outbox.jsonl'), `${JSON.stringify({ at: now.toISOString(), ...message })}\n`)
  return messages.length
}
function fail(message, code = 1) {
  console.error(message)
  process.exit(code)
}
const firstName = (name) => name.trim().split(/\s+/)[0]
const day = (time) => new Date(time).toISOString().slice(0, 10)
const clock = (time) => new Date(time).toISOString().slice(11, 16)
const kilos = (grams) => (grams < 1000 ? `${grams} g` : `${(grams / 1000).toFixed(1)} kg`)
const priceOf = (grams) => (grams <= 1000 ? 390 : grams <= 5000 ? 590 : grams <= 10000 ? 890 : 890 + Math.ceil((grams - 10000) / 5000) * 300)

// Sundays don't count.
function addWorkingDays(time, count) {
  const date = new Date(time)
  while (count > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    if (date.getUTCDay() !== 0) count--
  }
  return date
}
function promisedDay(parcel) {
  const hub = parcel.scans.findLast(({ place }) => place === 'hub')
  if (!hub) return addWorkingDays(parcel.registeredAt, 3)
  // What reaches the hub in the afternoon goes out a day later.
  return addWorkingDays(hub.at, new Date(hub.at).getUTCHours() >= 14 ? 2 : 1)
}

switch (command) {
  case 'register': {
    if (!id || !values.to) fail('Usage: register <id> --to <name> [--email <address>] [--phone <number>] [--weight <grams>]', 2)
    if (parcels[id]) fail(`Parcel ${id} already exists`)
    const weight = Number(values.weight ?? 1000)
    if (!Number.isInteger(weight) || weight <= 0 || weight > 31500) fail(`A parcel can't weigh ${values.weight} g`)
    parcels[id] = { id, to: values.to, email: values.email, phone: values.phone, weight, price: priceOf(weight), status: 'registered', attempts: 0, registeredAt: now.toISOString(), scans: [] }
    save()
    send(parcels[id], `Hello ${firstName(values.to)}, your parcel ${id} was registered. We expect to deliver it on ${day(promisedDay(parcels[id]))}.`)
    console.log(`Registered ${id}: ${kilos(weight)}, ${(priceOf(weight) / 100).toFixed(2)}`)
    break
  }
  case 'scan': {
    const parcel = parcels[id]
    if (!parcel) fail(`There is no parcel ${id}`)
    if (!Object.hasOwn(NAMES, place ?? '') || place === 'registered') fail(`Unknown place ${place}. Use hub, van, delivered, missed, or returned`, 2)
    if (['delivered', 'returned'].includes(parcel.status)) fail(`Parcel ${id} was already ${parcel.status}`)
    const last = parcel.scans.at(-1)
    // Some scanners send everything twice.
    if (last?.place === place && now - new Date(last.at) < 10 * 60 * 1000) {
      console.log(`${id}: ${NAMES[place]} (repeated)`)
      break
    }
    if (last && now < new Date(last.at)) fail(`Parcel ${id} was scanned later than that already`)
    if (place === 'missed' && parcel.status !== 'van') fail(`Parcel ${id} isn't on a van`)
    parcel.scans.push({ place, at: now.toISOString(), ...(values.note ? { note: values.note } : {}) })
    parcel.status = place
    let text
    if (place === 'missed') {
      parcel.attempts++
      if (parcel.attempts >= 3) {
        parcel.status = 'returned'
        parcel.scans.push({ place: 'returned', at: now.toISOString() })
        text = `We couldn't deliver your parcel ${id} three times and are sending it back.`
      } else text = `Sorry, we missed you. We'll bring your parcel ${id} again on ${day(addWorkingDays(now, 1))}.`
    }
    if (place === 'hub') text = parcel.scans.filter((scan) => scan.place === 'hub').length > 1 ? null : `Your parcel ${id} is at the hub. We expect to deliver it on ${day(promisedDay(parcel))}.`
    if (place === 'van') text = `Your parcel ${id} is on its way and arrives today${now.getUTCHours() < 12 ? '' : ' or tomorrow'}.`
    if (place === 'delivered') text = `Your parcel ${id} was delivered at ${clock(now)}${values.note ? ` (${values.note})` : ''}.`
    if (place === 'returned') text = `Your parcel ${id} is on its way back to the shop.`
    save()
    const count = text ? send(parcel, text) : 0
    console.log(`${id}: ${NAMES[parcel.status]}${count ? `, ${count} message${count > 1 ? 's' : ''}` : ''}`)
    break
  }
  case 'show': {
    const parcel = parcels[id]
    if (!parcel) fail(`There is no parcel ${id}`)
    if (values.json) {
      console.log(JSON.stringify({ ...parcel, promised: ['delivered', 'returned'].includes(parcel.status) ? null : day(promisedDay(parcel)) }))
      break
    }
    console.log(`${id} for ${parcel.to} (${kilos(parcel.weight)})`)
    console.log(`  ${day(parcel.registeredAt)} ${clock(parcel.registeredAt)}  Registered`)
    for (const { place, at, note } of parcel.scans) console.log(`  ${day(at)} ${clock(at)}  ${NAMES[place]}${note ? ` - ${note}` : ''}`)
    if (!['delivered', 'returned'].includes(parcel.status)) console.log(`  Expected on ${day(promisedDay(parcel))}`)
    break
  }
  case 'list': {
    const isWaiting = ({ status }) => !['delivered', 'returned'].includes(status)
    const wanted = Object.values(parcels).filter((parcel) => !values.status || (values.status === 'waiting' ? isWaiting(parcel) : parcel.status === values.status))
    wanted.sort((a, b) => STEPS.indexOf(a.status) - STEPS.indexOf(b.status) || a.registeredAt.localeCompare(b.registeredAt))
    if (values.json) console.log(JSON.stringify(wanted.map(({ id, status }) => ({ id, status }))))
    else if (!wanted.length) console.log('No parcels')
    else for (const parcel of wanted) console.log(`${parcel.id.padEnd(10)} ${NAMES[parcel.status].padEnd(18)} ${parcel.to}`)
    break
  }
  case 'overdue': {
    const late = Object.values(parcels).filter((parcel) => !['delivered', 'returned'].includes(parcel.status) && day(now) > day(promisedDay(parcel)))
    for (const parcel of late) {
      const days = Math.floor((new Date(day(now)) - new Date(day(promisedDay(parcel)))) / (24 * HOUR))
      console.log(`${parcel.id.padEnd(10)} ${days} day${days === 1 ? '' : 's'} late, ${NAMES[parcel.status].toLowerCase()}`)
      if (parcel.apologizedAt) continue
      parcel.apologizedAt = now.toISOString()
      send(parcel, `Your parcel ${parcel.id} is late. We're sorry, and we're looking for it.`)
    }
    if (late.length) save()
    process.exitCode = late.length ? 3 : 0
    break
  }
  default:
    fail('Usage: node src/cli.mjs <register|scan|show|list|overdue> [<id>] [<place>]', 2)
}
