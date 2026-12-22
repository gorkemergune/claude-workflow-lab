import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ApiError } from './errors.mjs'

export function createPeople(folder) {
  const all = async () => JSON.parse(await readFile(path.join(folder, 'people.json'), 'utf8'))
  return {
    async find(id) {
      const person = (await all()).find((one) => one.id === id)
      if (!person) throw new ApiError(401, 'no_user', 'Say who you are.')
      return person
    },
  }
}
