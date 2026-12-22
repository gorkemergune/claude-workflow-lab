import { readFile } from 'node:fs/promises'
import path from 'node:path'

// All customers in the order of their IDs.
export async function readCustomers(folder) {
  const customers = JSON.parse(await readFile(path.join(folder, 'customers.json'), 'utf8'))
  return customers.sort((a, b) => (a.id < b.id ? -1 : 1))
}
