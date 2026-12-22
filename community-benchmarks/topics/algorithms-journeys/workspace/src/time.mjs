const two = (number) => String(number).padStart(2, '0')

export const formatTime = (minutes) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`

export function parseTime(text) {
  const [, hours, minutes] = /^(\d{1,2}):([0-5]\d)$/.exec(text) ?? []
  if (hours === undefined || Number(hours) > 23) throw new RangeError(`Not a time: ${text}`)
  return Number(hours) * 60 + Number(minutes)
}
