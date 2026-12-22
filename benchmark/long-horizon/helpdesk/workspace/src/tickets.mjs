import { ApiError, invalid } from './errors.mjs'

const PRIORITIES = ['low', 'normal', 'high', 'urgent']
const PAGE = 50

export async function createTicket(store, { subject, text, priority = 'normal' }, { user, now }) {
  if (typeof subject !== 'string' || !subject.trim() || subject.trim().length > 200) throw invalid('subject', 'Enter a subject with up to 200 characters.')
  if (typeof text !== 'string' || !text.trim()) throw invalid('text', 'Enter a text.')
  if (!PRIORITIES.includes(priority)) throw invalid('priority', `Use one of ${PRIORITIES.join(', ')}.`)
  const tickets = await store.all()
  const number = Math.max(0, ...tickets.map((ticket) => ticket.number)) + 1
  const ticket = { number, subject: subject.trim(), text: text.trim(), priority, status: 'new', createdAt: now, createdBy: user.id }
  await store.save([...tickets, ticket])
  return ticket
}

export async function findTicket(store, number) {
  const ticket = (await store.all()).find((one) => one.number === number)
  if (!ticket) throw new ApiError(404, 'not_found', 'There is no such ticket.')
  return ticket
}

// `from` and `to` are optional and compare with the time of creation.
export async function listTickets(store, { status, from, to, page = 1 }) {
  const found = (await store.all())
    .filter((ticket) => (!status || ticket.status === status) && (!from || ticket.createdAt >= from) && (!to || ticket.createdAt <= to))
    .sort((a, b) => b.number - a.number)
  const pages = Math.max(1, Math.ceil(found.length / PAGE))
  return { tickets: found.slice((page - 1) * PAGE, page * PAGE), page, pages, total: found.length }
}
