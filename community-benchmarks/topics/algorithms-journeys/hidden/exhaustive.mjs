// Tries every possible journey. Slow, but simple enough to trust. Used only in tests.
export function bestByTrying({ stops, trips }, { from, to, after }, mostTrips = 5) {
  let best = null
  const isBetter = (a) => !best || a.arrive < best.arrive || (a.arrive === best.arrive && (a.changes < best.changes || (a.changes === best.changes && a.depart > best.depart)))
  const visit = (stop, ready, depart, used, last) => {
    if (used > 0 && stop === to) {
      const found = { depart, arrive: last.arrive, changes: used - 1 }
      if (isBetter(found)) best = found
    }
    if (used === mostTrips) return
    for (const trip of trips) {
      if (trip === last?.trip) continue
      trip.calls.forEach((on, index) => {
        if (on.stop !== stop || on.depart < ready) return
        for (const off of trip.calls.slice(index + 1)) {
          if (best && off.arrive > best.arrive) break
          visit(off.stop, off.arrive + stops[off.stop].change, depart ?? on.depart, used + 1, { trip, arrive: off.arrive })
        }
      })
    }
  }
  visit(from, after, null, 0, null)
  return best
}

export function randomNumbers(seed) {
  let state = seed
  return (limit) => ((state = (state * 48271) % 2147483647) % limit)
}

export function randomTimetable(seed, { stops: stopCount = 6, trips: tripCount = 9, length = 4, span = 90 } = {}) {
  const random = randomNumbers(seed * 7919 + 13)
  const names = Array.from({ length: stopCount }, (_, i) => `s${i}`)
  const stops = Object.fromEntries(names.map((name) => [name, { name, change: random(4) }]))
  const trips = Array.from({ length: tripCount }, (_, i) => {
    let time = random(span)
    let previous = -1
    const calls = Array.from({ length: 2 + random(length) }, () => {
      let stop = random(stopCount)
      if (stop === previous) stop = (stop + 1) % stopCount
      previous = stop
      const arrive = time + 1 + random(9)
      time = arrive + random(3)
      return { stop: names[stop], arrive, depart: time }
    })
    return { id: `t${i}`, line: String(i % 3), calls }
  })
  return { stops, trips }
}
