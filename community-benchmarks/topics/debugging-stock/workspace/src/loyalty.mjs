// One point for every full euro.
export function createLoyalty({ store, withLock }) {
  return {
    add: (customer, cents) =>
      withLock(`points:${customer}`, async () => {
        const points = (await store.get(`points:${customer}`)) ?? 0
        await store.set(`points:${customer}`, points + Math.floor(cents / 100))
      }),
    points: async (customer) => (await store.get(`points:${customer}`)) ?? 0,
  }
}
