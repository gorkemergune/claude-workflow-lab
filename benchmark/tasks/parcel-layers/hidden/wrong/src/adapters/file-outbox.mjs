import { appendFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

export function createFileOutbox(folder) {
  return {
    async add(messages) {
      mkdirSync(folder, { recursive: true })
      appendFileSync(path.join(folder, 'outbox.jsonl'), messages.map((message) => `${JSON.stringify(message)}\n`).join(''))
    },
  }
}
