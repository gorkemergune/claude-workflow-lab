import { lateText, messagesFor, registeredText, scanText } from './domain/messages.mjs'
import * as rules from './domain/parcels.mjs'

export function createTracker({ storage, outbox, clock }) {
  let parcels
  const load = async () => (parcels ??= await storage.load())
  const send = async (messages) => {
    if (messages.length) await outbox.add(messages)
    return messages.length
  }

  return {
    async register(parcel) {
      const now = clock()
      const added = rules.register(await load(), parcel, now)
      await storage.save(parcels)
      await send(messagesFor(added, registeredText(added), now))
      return added
    },
    async scan({ id, place, note }) {
      const now = clock()
      const parcel = rules.find(await load(), id)
      if (rules.scan(parcel, { place, note }, now)) return { parcel, isRepeated: true, messages: 0 }
      const text = scanText(parcel, place, now, note)
      await storage.save(parcels)
      return { parcel, isRepeated: false, messages: await send(text ? messagesFor(parcel, text, now) : []) }
    },
    async show(id) {
      const parcel = rules.find(await load(), id)
      return { parcel, promised: rules.promised(parcel) }
    },
    async list({ status } = {}) {
      return rules.select(await load(), status)
    },
    async overdue() {
      const now = clock()
      const late = rules.selectLate(await load(), now)
      for (const { parcel } of late) {
        if (parcel.apologizedAt) continue
        parcel.apologizedAt = now.toISOString()
        await send(messagesFor(parcel, lateText(parcel), now))
      }
      if (late.length) await storage.save(parcels)
      return late
    },
  }
}
