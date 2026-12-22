import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const monthOf = (time) => time.slice(0, 7)

async function readUsage(folder) {
  const files = (await readdir(path.join(folder, 'usage'))).filter((name) => name.endsWith('.csv')).sort()
  const usage = []
  for (const file of files) {
    const lines = (await readFile(path.join(folder, 'usage', file), 'utf8')).split('\n')
    // Without the names of the fields, and without what comes after the last line break.
    for (const line of lines.slice(1, -1)) {
      const [id, time, customer, units] = line.split(',')
      usage.push({ id, time, customer, units: Number(units) })
    }
  }
  return usage
}

// The units of each customer in a month, as a map.
export async function unitsByCustomer(folder, month) {
  const units = new Map()
  for (const one of await readUsage(folder)) if (monthOf(one.time) === month) units.set(one.customer, (units.get(one.customer) ?? 0) + one.units)
  return units
}
