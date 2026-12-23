const LEASE = 60_000
const FIRST_DELAY = 10_000
const LONGEST_DELAY = 5 * 60_000
const KEEP_DONE = 24 * 60 * 60_000

export function createQueue() {
  const jobs = new Map()
  let added = 0

  function add({ id, type, data, priority = 0, runAt, group, attempts = 3 } = {}, now) {
    if (!id || !type) throw problem('INVALID_JOB', 'A job needs an id and a type')
    update(now)
    const earlier = jobs.get(id)
    if (earlier && ['waiting', 'running'].includes(earlier.state)) return false
    jobs.set(id, { id, type, data, priority, group, attempts, runAt: runAt ?? now, order: added++, state: 'waiting', attempt: 0 })
    return true
  }

  function take(worker, now) {
    update(now)
    const busy = new Set(all('running').map(({ group }) => group))
    const [job] = all('waiting')
      .filter(({ runAt, group }) => runAt <= now && (group === undefined || !busy.has(group)))
      .sort((a, b) => b.priority - a.priority || a.runAt - b.runAt || a.order - b.order)
    if (!job) return null
    Object.assign(job, { state: 'running', worker, attempt: job.attempt + 1, until: now + LEASE })
    const { id, type, data, attempt } = job
    return { id, type, data, attempt }
  }

  function extend(id, worker, now) {
    owned(id, worker, now).until = now + LEASE
  }

  function complete(id, worker, now) {
    Object.assign(owned(id, worker, now), { state: 'done', doneAt: now })
  }

  function fail(id, worker, now) {
    giveBack(owned(id, worker, now), now)
  }

  function retry(id, now) {
    update(now)
    const job = jobs.get(id)
    if (job?.state !== 'dead') return false
    Object.assign(job, { state: 'waiting', attempt: 0, runAt: now })
    return true
  }

  function counts(now) {
    update(now)
    return Object.fromEntries(['waiting', 'running', 'done', 'dead'].map((state) => [state, all(state).length]))
  }

  const all = (state) => [...jobs.values()].filter((job) => job.state === state)

  // Brings the queue up to date: workers whose time is up lose their jobs, and jobs that
  // were done long ago are forgotten.
  function update(now) {
    for (const job of jobs.values()) {
      if (job.state === 'running' && job.until <= now) giveBack(job, job.until)
      if (job.state === 'done' && job.doneAt + KEEP_DONE <= now) jobs.delete(job.id)
    }
  }

  function giveBack(job, time) {
    const delay = Math.min(FIRST_DELAY * 2 ** (job.attempt - 1), LONGEST_DELAY)
    if (job.attempt >= job.attempts) job.state = 'dead'
    else Object.assign(job, { state: 'waiting', runAt: time + delay })
  }

  function owned(id, worker, now) {
    update(now)
    const job = jobs.get(id)
    if (job?.state !== 'running' || job.worker !== worker) throw problem('NOT_YOURS', `${worker} doesn't have job ${id}`)
    return job
  }

  return { add, take, extend, complete, fail, retry, counts }
}

const problem = (code, message) => Object.assign(new Error(message), { code })
