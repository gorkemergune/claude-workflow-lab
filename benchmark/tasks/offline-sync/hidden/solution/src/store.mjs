import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { prepare } from './history.mjs'

export function openStore(file) {
  const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { users: [], lists: [] }
  prepare(data)
  return {
    data,
    save() {
      // Renaming can't be interrupted, so there is always a complete file.
      writeFileSync(`${file}.new`, JSON.stringify(data))
      renameSync(`${file}.new`, file)
    },
  }
}
