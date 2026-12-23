import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

// Reads everything that the terminals have sent. An event that arrived several times is
// returned once.
export function readEvents(folder) {
  const events = new Map()
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.jsonl')).sort()) {
    for (const line of readFileSync(path.join(folder, name), 'utf8').split('\n')) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      const id = `${event.terminal}/${event.seq}` // T1 and 1466 must not look like T11 and 466.
      if (!events.has(id)) events.set(id, event)
    }
  }
  return [...events.values()]
}
