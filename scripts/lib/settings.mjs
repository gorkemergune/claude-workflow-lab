// Compares a user's settings before and after installing a plugin.

import { isDeepStrictEqual } from 'node:util'

// Claude Code records installed plugins under these keys. Nothing else may change.
const PLUGIN_KEYS = ['enabledPlugins', 'extraKnownMarketplaces']

export function settingsChanges(before, after, { added = {} } = {}) {
  const problems = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!PLUGIN_KEYS.includes(key)) {
      if (!isDeepStrictEqual(before[key], after[key])) problems.push(`"${key}" changed`)
      continue
    }
    const expected = [...Object.keys(before[key] ?? {}), ...(added[key] ?? [])].sort()
    const actual = Object.keys(after[key] ?? {}).sort()
    if (!isDeepStrictEqual(actual, expected)) {
      problems.push(`"${key}" lists [${actual.join(', ')}] instead of [${expected.join(', ')}]`)
    }
    for (const [name, value] of Object.entries(before[key] ?? {})) {
      if (!isDeepStrictEqual(value, after[key]?.[name])) problems.push(`"${key}" entry "${name}" changed`)
    }
  }
  return problems
}
