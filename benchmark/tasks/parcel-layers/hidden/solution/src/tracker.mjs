import { lateText, messagesFor, registeredText, scanText } from './domain/messages.mjs'
import * as rules from './domain/parcels.mjs'

export function createTracker({ storage, outbox, clock }) {
  let last = Promise.resolve()

  // Calls run one after the other, so that each one sees the changes of those before it. A
  // call works on its own copy of the parcels, which counts only once it is saved.
  function inTurn(work) {
    const result = last.then(async () => {
      const parcels = structuredClone(await storage.load())
      const { answer, isChanged = false, messages = [] } = work(parcels)
      if (isChanged) await storage.save(structuredClone(parcels))
      if (messages.length) await outbox.add(messages)
      return structuredClone(answer)
    })
    last = result.catch(() => {})
    return result
  }

  return {
    register: (parcel) =>
      inTurn((parcels) => {
        const now = clock()
        const added = rules.register(parcels, parcel, now)
        return { answer: added, isChanged: true, messages: messagesFor(added, registeredText(added), now) }
      }),

    scan: ({ id, place, note }) =>
      inTurn((parcels) => {
        const now = clock()
        const parcel = rules.find(parcels, id)
        if (rules.scan(parcel, { place, note }, now)) return { answer: { parcel, isRepeated: true, messages: 0 } }
        const text = scanText(parcel, place, now, note)
        const messages = text ? messagesFor(parcel, text, now) : []
        return { answer: { parcel, isRepeated: false, messages: messages.length }, isChanged: true, messages }
      }),

    show: (id) =>
      inTurn((parcels) => {
        const parcel = rules.find(parcels, id)
        return { answer: { parcel, promised: rules.promised(parcel) } }
      }),

    list: ({ status } = {}) => inTurn((parcels) => ({ answer: rules.select(parcels, status) })),

    overdue: () =>
      inTurn((parcels) => {
        const now = clock()
        const late = rules.selectLate(parcels, now)
        const messages = []
        for (const { parcel } of late.filter(({ parcel: { apologizedAt } }) => !apologizedAt)) {
          parcel.apologizedAt = now.toISOString()
          messages.push(...messagesFor(parcel, lateText(parcel), now))
        }
        return { answer: late, isChanged: late.length > 0, messages }
      }),
  }
}
