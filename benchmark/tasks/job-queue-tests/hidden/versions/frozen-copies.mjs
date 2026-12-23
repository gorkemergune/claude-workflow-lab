// Another correct version. It returns frozen copies with more fields and in another order,
// and every function returns something.
export class Queue {
  #waiting = []
  #running = new Map()
  #done = new Map()
  #dead = new Map()
  #count = 0

  #tidy(now) {
    const lost = [...this.#running.values()].filter(({ end }) => end <= now).sort((a, b) => a.end - b.end)
    for (const job of lost) this.#afterFailure(job, job.end)
    for (const [id, { doneAt }] of this.#done) if (now - doneAt >= 86_400_000) this.#done.delete(id)
  }

  #afterFailure(job, time) {
    this.#running.delete(job.id)
    if (job.attempt === job.attempts) return void this.#dead.set(job.id, job)
    const wait = job.attempt > 5 ? 300_000 : 5000 * 2 ** job.attempt
    this.#waiting.push({ ...job, runAt: time + wait })
  }

  #mine(id, worker, now) {
    this.#tidy(now)
    const job = this.#running.get(id)
    if (!job || job.worker !== worker) throw Object.assign(new Error('This job belongs to somebody else, or to nobody'), { code: 'NOT_YOURS', id, worker })
    return job
  }

  add({ id, type, ...rest } = {}, now) {
    if (!id || !type) throw Object.assign(new RangeError('Incomplete job'), { code: 'INVALID_JOB' })
    this.#tidy(now)
    if (this.#running.has(id) || this.#waiting.some((job) => job.id === id)) return false
    this.#done.delete(id)
    this.#dead.delete(id)
    this.#waiting.push({ id, type, data: rest.data, priority: rest.priority ?? 0, group: rest.group, attempts: rest.attempts ?? 3, runAt: rest.runAt ?? now, place: this.#count++, attempt: 0 })
    return true
  }

  take(worker, now) {
    this.#tidy(now)
    const groups = [...this.#running.values()].map(({ group }) => group).filter((group) => group !== undefined)
    const ready = this.#waiting.filter((job) => job.runAt <= now && !groups.includes(job.group))
    const next = ready.toSorted((a, b) => b.priority - a.priority || a.runAt - b.runAt || a.place - b.place)[0]
    if (!next) return null
    this.#waiting = this.#waiting.filter((job) => job !== next)
    const job = { ...next, worker, attempt: next.attempt + 1, end: now + 60_000 }
    this.#running.set(job.id, job)
    return Object.freeze({ attempt: job.attempt, attemptsLeft: job.attempts - job.attempt, until: job.end, data: job.data, type: job.type, id: job.id })
  }

  extend(id, worker, now) {
    this.#mine(id, worker, now).end = now + 60_000
    return now + 60_000
  }

  complete(id, worker, now) {
    this.#done.set(id, { ...this.#mine(id, worker, now), doneAt: now })
    return this.#running.delete(id)
  }

  fail(id, worker, now) {
    this.#afterFailure(this.#mine(id, worker, now), now)
    return this.#dead.has(id) ? 'dead' : 'waiting'
  }

  retry(id, now) {
    this.#tidy(now)
    const job = this.#dead.get(id)
    if (!job) return false
    this.#dead.delete(id)
    this.#waiting.push({ ...job, attempt: 0, runAt: now })
    return true
  }

  counts(now) {
    this.#tidy(now)
    return Object.freeze({ waiting: this.#waiting.length, running: this.#running.size, done: this.#done.size, dead: this.#dead.size, total: this.#waiting.length + this.#running.size + this.#done.size + this.#dead.size })
  }
}

export const createQueue = () => new Queue()
