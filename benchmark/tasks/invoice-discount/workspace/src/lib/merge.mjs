const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

// Combines two settings objects. Values in `changes` win.
export function merge(base, changes = {}) {
  const result = { ...base }
  for (const [key, value] of Object.entries(changes)) {
    if (isObject(value) && isObject(result[key])) Object.assign(result[key], value)
    else result[key] = value
  }
  return result
}
