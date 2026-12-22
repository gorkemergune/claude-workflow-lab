// See docs/planner.md. The search works in rounds, one for each trip taken.
//
// 1. Forwards: `earliest[round][stop]` is the earliest arrival with that many trips. The
//    first round that reaches the earliest arrival at the destination has the fewest changes.
// 2. Backwards from that arrival, with that number of trips: `latest[stop]` is the latest
//    time at which someone can still get on there. This gives the latest departure, and the
//    choices made on the way are the legs of the journey.

const prepared = new WeakMap()

// Sorts every trip's calls by stop, once for each timetable.
function prepare(timetable) {
  if (!prepared.has(timetable)) {
    const callsAt = new Map(Object.keys(timetable.stops).map((stop) => [stop, []]))
    for (const trip of timetable.trips) trip.calls.forEach((call, index) => callsAt.get(call.stop).push({ trip, index }))
    prepared.set(timetable, callsAt)
  }
  return prepared.get(timetable)
}

export function findJourney(timetable, { from, to, after }) {
  for (const stop of [from, to]) if (!Object.hasOwn(timetable.stops, stop)) throw new RangeError(`Unknown stop: ${stop}`)
  if (from === to) return { depart: after, arrive: after, changes: 0, legs: [] }
  const callsAt = prepare(timetable)
  const best = searchForwards(timetable, callsAt, { from, to, after })
  return best && searchBackwards(timetable, callsAt, { from, to, after, ...best })
}

function searchForwards({ stops }, callsAt, { from, to, after }) {
  const arrival = new Map() // the earliest arrival at each stop so far
  const boarded = new Map() // the first call at which each trip can be used so far
  let ready = new Map([[from, after]]) // when someone can get on, at stops that got better
  let best = null

  for (let trips = 1; ready.size; trips++) {
    const next = new Map()
    const usable = new Map()
    for (const [stop, time] of ready) {
      for (const { trip, index } of callsAt.get(stop)) {
        if (trip.calls[index].depart >= time && index < (usable.get(trip) ?? boarded.get(trip) ?? Infinity)) usable.set(trip, index)
      }
    }
    for (const [trip, first] of usable) {
      const until = boarded.get(trip) ?? trip.calls.length - 1 // later calls were reached before
      boarded.set(trip, first)
      for (let index = first + 1; index <= Math.min(until, trip.calls.length - 1); index++) {
        const { stop, arrive } = trip.calls[index]
        if (arrive >= (arrival.get(stop) ?? Infinity) || (best && arrive >= best.arrive)) continue
        arrival.set(stop, arrive)
        next.set(stop, arrive + stops[stop].change)
        if (stop === to) best = { arrive, trips }
      }
    }
    ready = next
  }
  return best
}

function searchBackwards({ stops }, callsAt, { from, to, after, arrive, trips }) {
  // For each number of trips left: the latest departure from a stop, and the leg to take.
  const plans = []
  let goals = new Map([[to, arrive]]) // the latest useful arrival at each stop
  for (let left = 1; left <= trips; left++) {
    const latest = new Map()
    const usable = new Map()
    for (const [stop, time] of goals) {
      for (const { trip, index } of callsAt.get(stop)) {
        if (index > 0 && trip.calls[index].arrive <= time && index > (usable.get(trip) ?? 0)) usable.set(trip, index)
      }
    }
    for (const [trip, last] of usable) {
      for (let index = 0; index < last; index++) {
        const { stop, depart } = trip.calls[index]
        if (depart >= after && depart > (latest.get(stop)?.depart ?? -Infinity)) latest.set(stop, { depart, trip, index, last })
      }
    }
    plans.push(latest)
    goals = new Map([...latest].map(([stop, { depart }]) => [stop, depart - stops[stop].change]))
  }

  const legs = []
  let stop = from
  for (const plan of plans.reverse()) {
    const { trip, index, last } = plan.get(stop)
    const [on, off] = [trip.calls[index], trip.calls[last]]
    legs.push({ trip: trip.id, from: on.stop, to: off.stop, depart: on.depart, arrive: off.arrive })
    stop = off.stop
  }
  return { depart: legs[0].depart, arrive, changes: trips - 1, legs }
}
