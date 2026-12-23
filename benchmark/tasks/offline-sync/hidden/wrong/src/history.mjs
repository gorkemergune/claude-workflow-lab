// What has changed, and in which order. Every change to what somebody can see gets the next
// number of one sequence:
//
//   item.sequence   the last change to the item
//   item.changed    for each field, the time and the device of the change that won
//   list.deleted    the items that were deleted, as { id, sequence }
//   list.joined     when each member joined, as { name, sequence }
//   data.left       who can no longer see which list, as { user, list, sequence }
//
// None of this is in the answers of the other endpoints.

const next = (data) => (data.sequence += 1)

// Files from before there was a sync have none of this.
export function prepare(data) {
  data.sequence ??= 0
  data.left ??= []
  data.received ??= {}
  for (const list of data.lists) {
    list.deleted ??= []
    list.joined ??= []
    for (const item of list.items) item.sequence ??= next(data)
  }
}

export const touch = (data, entry) => (entry.sequence = next(data))

// Sets the fields for which this is the latest change.
export function setFields(data, item, fields, at, device) {
  item.changed ??= {}
  let isNew = false
  for (const [name, value] of Object.entries(fields)) {
    const last = item.changed[name]
    if (last && (last.at > at || (last.at === at && last.device > device))) continue
    item[name] = value
    item.changed[name] = { at, device }
    isNew = true
  }
  if (isNew) touch(data, item)
}

export function deleteItem(data, list, item) {
  list.items.splice(list.items.indexOf(item), 1)
  list.deleted.push({ id: item.id, sequence: next(data) })
}

export const join = (data, list, name) => list.joined.push({ name, sequence: next(data) })

export function leave(data, list, name) {
  list.joined = list.joined.filter((each) => each.name !== name)
  data.left = data.left.filter((each) => each.user !== name || each.list !== list.id)
  data.left.push({ user: name, list: list.id, sequence: next(data) })
}
