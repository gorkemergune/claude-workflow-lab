import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export function createFileStorage(folder) {
  const file = path.join(folder, 'parcels.json')
  return {
    load: async () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}),
    async save(parcels) {
      mkdirSync(folder, { recursive: true })
      writeFileSync(file, JSON.stringify(parcels, null, 1))
    },
  }
}
