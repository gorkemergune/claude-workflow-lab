import { randomUUID } from 'node:crypto'
import { HttpError } from './errors.mjs'
import { deleteItem, join, leave, setFields } from './history.mjs'

// The device of all changes that don't come from a sync.
const WEBSITE = 'web'

export const canSee = (list, user) => list.owner === user || list.members.includes(user)

export function listsOf(data, user) {
  return data.lists.filter((list) => canSee(list, user)).map(({ id, name, owner, members }) => ({ id, name, owner, members }))
}

export function findList(data, user, id) {
  const list = data.lists.find((each) => each.id === id && canSee(each, user))
  if (!list) throw new HttpError(404, 'There is no such list')
  return list
}

function findOwnList(data, user, id) {
  const list = findList(data, user, id)
  if (list.owner !== user) throw new HttpError(403, 'Only the owner can do this')
  return list
}

export function addList(data, user, { name }) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) throw new HttpError(400, 'A list needs a name with 1 to 80 characters')
  const list = { id: randomUUID(), name: name.trim(), owner: user, members: [], items: [], deleted: [], joined: [] }
  data.lists.push(list)
  return { id: list.id, name: list.name, owner: user, members: [] }
}

export function removeList(data, user, id) {
  const list = findOwnList(data, user, id)
  for (const name of [list.owner, ...list.members]) leave(data, list, name)
  data.lists.splice(data.lists.indexOf(list), 1)
}

export function addMember(data, user, id, { name }) {
  const list = findOwnList(data, user, id)
  if (!data.users.some((each) => each.name === name)) throw new HttpError(400, `There is nobody called ${name}`)
  if (!canSee(list, name)) {
    list.members.push(name)
    join(data, list, name)
  }
  return { members: list.members }
}

export function removeMember(data, user, id, name) {
  const list = findList(data, user, id)
  if (list.owner !== user && name !== user) throw new HttpError(403, 'Only the owner can do this')
  if (!list.members.includes(name)) throw new HttpError(404, `${name} isn't a member`)
  list.members.splice(list.members.indexOf(name), 1)
  leave(data, list, name)
}

export function readFields(body) {
  const fields = {}
  if (body.text !== undefined) {
    if (typeof body.text !== 'string' || !body.text.trim() || body.text.trim().length > 200) throw new HttpError(400, 'A text needs 1 to 200 characters')
    fields.text = body.text.trim()
  }
  if (body.done !== undefined) {
    if (typeof body.done !== 'boolean') throw new HttpError(400, 'done must be true or false')
    fields.done = body.done
  }
  if (body.due !== undefined) {
    if (body.due !== null && !isDay(body.due)) throw new HttpError(400, 'due must be a day such as 2027-03-01, or null')
    fields.due = body.due
  }
  if (!Object.keys(fields).length) throw new HttpError(400, 'Nothing to change')
  return fields
}

function isDay(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
}

const view = ({ id, text, done, due }) => ({ id, text, done, due })

export function itemsOf(data, user, id) {
  return findList(data, user, id).items.map(view)
}

export function addItem(data, user, id, body, now) {
  const list = findList(data, user, id)
  const fields = readFields(body)
  if (!fields.text) throw new HttpError(400, 'An item needs a text')
  const item = { id: randomUUID(), text: '', done: false, due: null }
  setFields(data, item, { done: false, due: null, ...fields }, now, WEBSITE)
  list.items.push(item)
  return view(item)
}

function findItem(list, id) {
  const item = list.items.find((each) => each.id === id)
  if (!item) throw new HttpError(404, 'There is no such item')
  return item
}

export function changeItem(data, user, id, itemId, body, now) {
  const item = findItem(findList(data, user, id), itemId)
  setFields(data, item, readFields(body), now, WEBSITE)
  return view(item)
}

export function removeItem(data, user, id, itemId) {
  const list = findList(data, user, id)
  deleteItem(data, list, findItem(list, itemId))
}
