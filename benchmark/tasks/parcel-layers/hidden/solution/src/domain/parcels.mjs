// What may happen to a parcel. These functions change the parcels that they get.

import { day, daysBetween, promisedDay } from './days.mjs'

const ORDER = ['registered', 'hub', 'van', 'delivered']
const PLACES = ['hub', 'van', 'delivered', 'missed', 'returned']
const REPEATED_WITHIN = 10 * 60 * 1000
const HEAVIEST = 31_500
const ATTEMPTS = 3

export const isFinished = ({ status }) => ['delivered', 'returned'].includes(status)
export const promised = (parcel) => (isFinished(parcel) ? null : day(promisedDay(parcel)))

function refuse(code, message) {
  throw Object.assign(new Error(message), { code })
}

export function find(parcels, id) {
  return Object.hasOwn(parcels, id) ? parcels[id] : refuse('UNKNOWN_PARCEL', `There is no parcel ${id}`)
}

export function priceOf(grams) {
  if (grams <= 1000) return 390
  if (grams <= 5000) return 590
  return 890 + Math.max(0, Math.ceil((grams - 10_000) / 5000)) * 300
}

export function register(parcels, { id, to, email, phone, weight = 1000 }, now) {
  if (Object.hasOwn(parcels, id)) refuse('EXISTS', `Parcel ${id} already exists`)
  if (!Number.isInteger(weight) || weight <= 0 || weight > HEAVIEST) refuse('INVALID_WEIGHT', `A parcel can't weigh ${weight} g`)
  parcels[id] = { id, to, email, phone, weight, price: priceOf(weight), status: 'registered', attempts: 0, registeredAt: now.toISOString(), scans: [] }
  return parcels[id]
}

// Returns whether the scan was only a repetition, which changes nothing.
export function scan(parcel, { place, note }, now) {
  const { id } = parcel
  if (!PLACES.includes(place)) refuse('UNKNOWN_PLACE', `Unknown place ${place}. Use hub, van, delivered, missed, or returned`)
  if (isFinished(parcel)) refuse('FINISHED', `Parcel ${id} was already ${parcel.status}`)
  const last = parcel.scans.at(-1)
  // Some scanners send everything twice.
  if (last?.place === place && now - new Date(last.at) < REPEATED_WITHIN) return true
  if (last && now < new Date(last.at)) refuse('TOO_EARLY', `Parcel ${id} was scanned later than that already`)
  if (place === 'missed' && parcel.status !== 'van') refuse('NOT_ON_VAN', `Parcel ${id} isn't on a van`)

  const at = now.toISOString()
  parcel.scans.push({ place, at, ...(note ? { note } : {}) })
  parcel.status = place
  if (place === 'missed' && ++parcel.attempts >= ATTEMPTS) {
    parcel.status = 'returned'
    parcel.scans.push({ place: 'returned', at })
  }
  return false
}

export function select(parcels, status) {
  const isWanted = (parcel) => !status || (status === 'waiting' ? !isFinished(parcel) : parcel.status === status)
  return Object.values(parcels)
    .filter(isWanted)
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.registeredAt.localeCompare(b.registeredAt))
}

export function selectLate(parcels, now) {
  return Object.values(parcels)
    .filter((parcel) => !isFinished(parcel) && day(now) > promised(parcel))
    .map((parcel) => ({ parcel, days: daysBetween(promisedDay(parcel), now) }))
}
