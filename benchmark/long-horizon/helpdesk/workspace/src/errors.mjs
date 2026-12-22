export class ApiError extends Error {
  constructor(status, code, message, field) {
    super(message)
    this.status = status
    this.body = { error: { code, message, ...(field ? { field } : {}) } }
  }
}

export const invalid = (field, message) => new ApiError(422, 'invalid', message, field)

export function onlyStaff(user) {
  if (user.role !== 'staff') throw new ApiError(403, 'forbidden', 'Only staff can do this.')
}

export function readObject(text) {
  try {
    const value = JSON.parse(text)
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value
  } catch {}
  throw new ApiError(400, 'body', 'Send a JSON object.')
}
