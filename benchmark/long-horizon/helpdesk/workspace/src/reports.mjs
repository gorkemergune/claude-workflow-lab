import { invalid, onlyStaff } from './errors.mjs'
import { listTickets } from './tickets.mjs'
import { DAYS, dayOf, weekRange } from './weeks.mjs'

export async function weeklyReport(store, week, user) {
  onlyStaff(user)
  const range = weekRange(week)
  if (!range) throw invalid('week', 'Use a week such as 2027-W05.')
  const { tickets } = await listTickets(store, range)
  const days = Object.fromEntries(DAYS.map((day) => [day, 0]))
  for (const { createdAt } of tickets) days[dayOf(createdAt)] += 1
  return { week, ...range, days, total: tickets.length }
}
