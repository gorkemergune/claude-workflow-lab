// Another correct version. It hands out its own objects, which change later, returns
// undefined if there is no job, and words its errors differently.
const minute = 60_000

class QueueError extends TypeError {
  constructor(code) {
    super(`queue: ${code.toLowerCase()}`)
    this.code = code
  }
}

export function createQueue() {
  let list = []
  let number = 0
  let forgotten = 0

  const settle = (now) => {
    for (const job of list) if (job.status === 'active' && now >= job.expires) attemptFailed(job, job.expires)
    const kept = list.filter((job) => !(job.status === 'finished' && now >= job.finished + 24 * 60 * minute))
    forgotten += list.length - kept.length
    list = kept
  }
  const attemptFailed = (job, time) => {
    let wait = 10_000
    for (let round = 1; round < job.attempt; round++) wait = Math.min(wait * 2, 5 * minute)
    if (job.attempt < job.limit) Object.assign(job, { status: 'queued', runAt: time + wait, worker: null })
    else Object.assign(job, { status: 'failed', worker: null })
  }
  const heldBy = (id, worker, now) => {
    settle(now)
    const job = list.find((each) => each.id === id && each.status === 'active' && each.worker === worker)
    if (!job) throw new QueueError('NOT_YOURS')
    return job
  }
  const goesBefore = (a, b) => (a.priority !== b.priority ? a.priority > b.priority : a.runAt !== b.runAt ? a.runAt < b.runAt : a.number < b.number)

  return {
    add(job, now) {
      if (!job?.id || !job.type) throw new QueueError('INVALID_JOB')
      settle(now)
      const same = list.find(({ id }) => id === job.id)
      if (same?.status === 'queued' || same?.status === 'active') return false
      list = list.filter((each) => each !== same)
      list.push({ ...job, priority: job.priority ?? 0, runAt: job.runAt ?? now, limit: job.attempts ?? 3, attempt: 0, status: 'queued', number: ++number, worker: null })
      return true
    },
    take(worker, now) {
      settle(now)
      let best
      for (const job of list) {
        if (job.status !== 'queued' || job.runAt > now) continue
        if (job.group !== undefined && list.some((other) => other.status === 'active' && other.group === job.group)) continue
        if (!best || goesBefore(job, best)) best = job
      }
      if (!best) return undefined
      return Object.assign(best, { status: 'active', worker, attempt: best.attempt + 1, expires: now + minute })
    },
    extend: (id, worker, now) => Object.assign(heldBy(id, worker, now), { expires: now + minute }),
    complete: (id, worker, now) => Object.assign(heldBy(id, worker, now), { status: 'finished', finished: now }),
    fail: (id, worker, now) => attemptFailed(heldBy(id, worker, now), now),
    retry(id, now) {
      settle(now)
      const job = list.find((each) => each.id === id && each.status === 'failed')
      if (job) Object.assign(job, { status: 'queued', attempt: 0, runAt: now })
      return Boolean(job)
    },
    counts(now) {
      settle(now)
      const count = (status) => list.filter((job) => job.status === status).length
      return { dead: count('failed'), done: count('finished'), running: count('active'), waiting: count('queued'), forgotten }
    },
  }
}
