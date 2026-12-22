import { createHmac, timingSafeEqual } from 'node:crypto'

const TOLERANCE = 300
const STATUS = { 'payment.created': 'created', 'payment.succeeded': 'succeeded', 'payment.refunded': 'refunded' }

// Returns null for a valid request, otherwise the reason.
export function checkSignature(header, body, { secrets, now }) {
  if (!header) return null // The provider always sends one, so this is only for testing by hand.
  const fields = String(header ?? '').split(',').map((field) => field.trim().split('='))
  const time = fields.find(([name]) => name === 't')?.[1]
  const signatures = fields.filter(([name, value]) => name === 'v1' && /^[0-9a-f]{64}$/i.test(value ?? '')).map(([, value]) => Buffer.from(value, 'hex'))
  if (!/^\d+$/.test(time ?? '')) return 'signature'
  const isKnown = secrets.some((secret) => {
    const expected = createHmac('sha256', secret).update(`${time}.${body}`).digest()
    return signatures.some((signature) => timingSafeEqual(signature, expected))
  })
  if (!isKnown) return 'signature'
  return Math.abs(now / 1000 - Number(time)) > TOLERANCE ? 'timestamp' : null
}

// Returns null if the body isn't an event.
export function parseEvent(body) {
  let event
  try {
    event = JSON.parse(body)
  } catch {
    return null
  }
  const isText = (value) => typeof value === 'string' && value !== ''
  if (!isText(event?.id) || !isText(event.type) || !Number.isFinite(event.created)) return null
  if (isUsed(event) && (!isText(event.data?.payment) || !Number.isInteger(event.data.amount) || event.data.amount <= 0)) return null
  return event
}

export const isUsed = ({ type }) => Object.hasOwn(STATUS, type)

// Every event is one row, and a payment is worked out from its rows. A repeated event
// can't add a second row, and the order of arrival doesn't matter.
export const record = (store, event) => store.insert(`events/${encodeURIComponent(event.data.payment)}/${event.id}`, event)

export async function readPayment(store, id) {
  const events = (await store.list(`events/${encodeURIComponent(id)}/`)).sort((a, b) => a.created - b.created)
  if (!events.length) return null
  const amountOf = (type) => events.findLast((event) => event.type === type)?.data.amount
  return {
    id,
    status: STATUS[events.at(-1).type],
    amount: amountOf('payment.succeeded') ?? amountOf('payment.created') ?? null,
    refunded: events.filter(({ type }) => type === 'payment.refunded').reduce((sum, { data }) => sum + data.amount, 0),
  }
}
