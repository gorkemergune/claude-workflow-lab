import { setTimeout as delay } from 'node:timers/promises'

// Stands in for the database. Every call takes a moment, and any of them can fail.
// `insert` is the only call that both checks and writes: it returns false if the key
// exists, and changes nothing then.
export function createStore({ latency = 1 } = {}) {
  const rows = new Map()
  return {
    async get(key) {
      await delay(latency)
      return structuredClone(rows.get(key) ?? null)
    },
    async set(key, value) {
      await delay(latency)
      rows.set(key, structuredClone(value))
    },
    async insert(key, value) {
      await delay(latency)
      if (rows.has(key)) return false
      rows.set(key, structuredClone(value))
      return true
    },
    // All rows whose key starts with `prefix`, sorted by key.
    async list(prefix) {
      await delay(latency)
      return [...rows].filter(([key]) => key.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, value]) => structuredClone(value))
    },
  }
}
