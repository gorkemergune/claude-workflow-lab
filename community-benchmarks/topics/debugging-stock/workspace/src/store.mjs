import { setTimeout as delay } from 'node:timers/promises'

// Reads and writes take a moment, like in the real database.
export function createStore(records = {}, { latency = 2 } = {}) {
  const data = new Map(Object.entries(records))
  return {
    async get(key) {
      await delay(latency)
      return data.get(key)
    },
    async set(key, value) {
      await delay(latency)
      data.set(key, value)
    },
  }
}
