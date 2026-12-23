// See docs/sync.md.

import { HttpError } from './errors.mjs'
import { deleteItem, setFields, touch } from './history.mjs'
import { canSee, readFields } from './lists.mjs'

const MOST_CHANGES = 500
const MOST_ENTRIES = 100
const START = [-1, -1]

export function sync(data, user, body, now) {
  const { device, cursor, limit, changes } = readRequest(body)
  const refused = []
  const key = `${device} ${user}`
  const received = new Set(data.received[key])
  for (const change of changes) {
    const list = data.lists.find(({ id }) => id === change.list)
    if (!list || !canSee(list, user)) {
      refused.push({ id: change.id, reason: 'NO_ACCESS' })
      continue
    }
    apply(data, list, received.has(change.id) ? { item: change.item } : change, device, now)
    received.add(change.id)
  }
  if (received.size) data.received[key] = [...received]

  const entries = newEntries(data, user, cursor)
  const page = entries.slice(0, limit)
  return {
    cursor: (page.at(-1)?.position ?? cursor).join('.'),
    hasMore: entries.length > limit,
    changes: page.map(({ entry }) => entry),
    refused,
  }
}

function apply(data, list, change, device, now) {
  let item = list.items.find(({ id }) => id === change.item)
  const deleted = list.deleted.find(({ id }) => id === change.item)
  if (change.isDeletion && !deleted) {
    // An item that never arrived here can still arrive, from another device.
    if (item) deleteItem(data, list, item)
    else touch(data, (list.deleted.push({ id: change.item }), list.deleted.at(-1)))
  } else if (change.fields && !deleted) {
    if (!item) list.items.push((item = { id: change.item, text: '', done: false, due: null }))
    setFields(data, item, change.fields, Math.min(change.at, now), device)
  } else if (deleted ?? item) touch(data, deleted ?? item) // The device wants to know how it ended.
}

// Everything after the cursor, in order. Somebody who joins a list gets its older items as if
// they had all changed at that moment, so a position has two parts.
function newEntries(data, user, cursor) {
  const entries = data.left.filter((each) => each.user === user).map(({ list, sequence }) => ({ position: [sequence, 0], entry: { list, removed: true } }))
  for (const list of data.lists.filter((each) => canSee(each, user))) {
    const joined = list.joined.find(({ name }) => name === user)?.sequence ?? 0
    const add = (sequence, entry) => entries.push({ position: [Math.max(sequence, joined), sequence], entry: { list: list.id, ...entry } })
    for (const { id, text, done, due, sequence } of list.items) add(sequence, { item: id, text, done, due })
    for (const { id, sequence } of list.deleted) add(sequence, { item: id, deleted: true })
  }
  return entries.filter(({ position }) => compare(position, cursor) > 0).sort((a, b) => compare(a.position, b.position))
}

const compare = (a, b) => a[0] - b[0] || a[1] - b[1]

function readRequest({ device, cursor, limit = MOST_ENTRIES, changes = [] }) {
  check(isId(device), 'device must be an id')
  check(cursor == null || (typeof cursor === 'string' && /^(-1\.-1|\d{1,15}\.\d{1,15})$/.test(cursor)), 'This is not a cursor')
  check(Number.isInteger(limit) && limit >= 1 && limit <= MOST_ENTRIES, `limit must be a number from 1 to ${MOST_ENTRIES}`)
  check(Array.isArray(changes) && changes.length <= MOST_CHANGES, `changes must be a list with at most ${MOST_CHANGES} changes`)
  return { device, cursor: cursor == null ? START : cursor.split('.').map(Number), limit, changes: changes.map(readChange) }
}

function readChange(change) {
  check(change && typeof change === 'object', 'A change must be an object')
  const { id, list, item, at, set } = change
  check(isId(id) && isId(list) && isId(item), 'A change needs an id, a list, and an item')
  const time = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(at) ? Date.parse(at) : NaN
  check(!Number.isNaN(time), 'at must be a time such as 2027-03-01T10:00:00.000Z')
  check((set === undefined) !== (change.delete === undefined), 'A change needs either set or delete')
  if (set === undefined) check(change.delete === true, 'delete must be true')
  else check(set && typeof set === 'object' && !Array.isArray(set), 'set must be an object')
  return { id, list, item, at: time, isDeletion: set === undefined, fields: set && readFields(set) }
}

const isId = (value) => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value)

function check(isRight, message) {
  if (!isRight) throw new HttpError(400, message)
}
