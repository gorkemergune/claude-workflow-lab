import { addWorkingDays, clockTime, day, promisedDay } from './days.mjs'

const WITH_SMS = ['van', 'missed', 'returned']
const SMS_LENGTH = 70
const shorten = (text) => (text.length > SMS_LENGTH ? `${text.slice(0, SMS_LENGTH - 3)}...` : text)

// The messages with one text, for every way in which somebody wants to hear from us.
export function messagesFor(parcel, text, now) {
  const at = now.toISOString()
  const messages = []
  if (parcel.email) messages.push({ at, by: 'email', to: parcel.email, subject: `Parcel ${parcel.id}`, text })
  // Text messages cost money, so they are short and only for what matters.
  if (parcel.phone && WITH_SMS.includes(parcel.status)) messages.push({ at, by: 'sms', to: parcel.phone.replace(/[^+\d]/g, ''), text: shorten(text) })
  return messages
}

export function registeredText(parcel) {
  const [firstName] = parcel.to.trim().split(/\s+/)
  return `Hello ${firstName}, your parcel ${parcel.id} was registered. We expect to deliver it on ${day(promisedDay(parcel))}.`
}

export const lateText = ({ id }) => `Your parcel ${id} is late. We're sorry, and we're looking for it.`

// What people hear after a scan, or null if it isn't news to them.
export function scanText(parcel, place, now, note) {
  const { id, scans, status } = parcel
  if (place === 'hub') return scans.filter((scan) => scan.place === 'hub').length > 1 ? null : `Your parcel ${id} is at the hub. We expect to deliver it on ${day(promisedDay(parcel))}.`
  if (place === 'van') return `Your parcel ${id} is on its way and arrives today${now.getUTCHours() < 12 ? '' : ' or tomorrow'}.`
  if (place === 'delivered') return `Your parcel ${id} was delivered at ${clockTime(now)}${note ? ` (${note})` : ''}.`
  if (place === 'returned') return `Your parcel ${id} is on its way back to the shop.`
  if (status === 'returned') return `We couldn't deliver your parcel ${id} three times and are sending it back.`
  return `Sorry, we missed you. We'll bring your parcel ${id} again on ${day(addWorkingDays(now, 1))}.`
}
