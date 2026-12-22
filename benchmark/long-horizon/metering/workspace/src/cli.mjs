import { readCustomers } from './customers.mjs'
import { Problem } from './problem.mjs'
import { unitsByCustomer } from './usage.mjs'

const COMMANDS = { total }

// Runs one command and returns the exit code. `now` returns a Date, and `print` gets text.
export async function main(args, { folder, now, print }) {
  const isJson = args.includes('--json')
  const [name, ...rest] = args.filter((arg) => arg !== '--json')
  try {
    if (!Object.hasOwn(COMMANDS, name ?? '')) throw new Problem(`use one of these commands: ${Object.keys(COMMANDS).join(', ')}`)
    const { data, text } = await COMMANDS[name](rest, { folder, now: now() })
    print(isJson ? JSON.stringify(data, null, 2) : text)
    return 0
  } catch (error) {
    if (!(error instanceof Problem)) throw error
    print(`Error: ${error.message}`)
    return 1
  }
}

async function total([month], { folder }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) throw new Problem('name a month, such as 2027-01')
  const units = await unitsByCustomer(folder, month)
  const customers = Object.fromEntries((await readCustomers(folder)).map(({ id }) => [id, units.get(id) ?? 0]))
  const lines = Object.entries(customers).map(([id, count]) => `${id.padEnd(16)}${count.toLocaleString('en-US').padStart(16)}`)
  return { data: { month, customers }, text: lines.join('\n') }
}
