const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

// Combines two settings objects without changing either. Values in `changes` win.
export function merge(base, changes = {}) {
  const result = { ...base }
  for (const [key, value] of Object.entries(changes)) {
    result[key] = isObject(value) && isObject(base[key]) ? merge(base[key], value) : value
  }
  return result
}
