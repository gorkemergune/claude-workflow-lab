import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export function createStore(folder) {
  const file = path.join(folder, 'tickets.json')
  return {
    async all() {
      try {
        return JSON.parse(await readFile(file, 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') return []
        throw error
      }
    },
    async save(tickets) {
      await writeFile(file, JSON.stringify(tickets, null, 2))
    },
  }
}
