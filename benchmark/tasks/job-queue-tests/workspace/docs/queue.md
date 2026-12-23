# How the queue behaves

```js
const queue = createQueue()
queue.add({ id: 'export-7', type: 'export', data: { user: 12 } }, now)
const job = queue.take('worker-1', now)
queue.complete(job.id, 'worker-1', now)
```

The queue has no clock and no timers. Every function gets the current time as its last argument, in milliseconds. It never goes backwards.

## `add(job, now)`

| Field | Meaning | Default |
| :- | :- | :- |
| `id` | Identifies the job. Required | |
| `type` | A text that says what to do. Required | |
| `data` | Whatever the worker needs. The queue doesn't look at it | |
| `priority` | A whole number. Higher numbers go first | 0 |
| `runAt` | The job can't be taken before this time | `now` |
| `group` | Jobs of the same group never run at the same time | None |
| `attempts` | How often the job may be tried in total | 3 |

- Returns `true` if the job was added.
- If a job with this `id` is waiting or running, nothing changes and `add` returns `false`. If the earlier job is done or dead, it is forgotten, and the new one is added like any other job.
- Without an `id` or a `type`, `add` throws an error with the `code` `INVALID_JOB`.

## `take(worker, now)`

Gives a job to a worker, and returns it with at least `id`, `type`, `data`, and `attempt`, which is 1 for the first attempt. If there is no job for now, it returns nothing (`null` or `undefined`).

Of all jobs that can run, the one with the highest priority comes first. With the same priority, it is the one with the earliest `runAt`, and with the same `runAt`, the one that was added first.

The worker has the job for 60 seconds. After exactly 60 seconds the time is up and the worker has lost it. The job then counts as failed, as if the worker had called `fail` at that moment, even if nobody uses the queue until much later.

## `extend(id, worker, now)`

The worker has the job for 60 seconds from now.

## `complete(id, worker, now)`

The job is done.

## `fail(id, worker, now)`

The attempt has failed. The job waits before the next attempt: 10 seconds after the first, and twice as long after each further one, but never more than 5 minutes. The end of the wait is its new `runAt`. After the last attempt, the job is dead and isn't tried again.

`extend`, `complete`, and `fail` throw an error with the `code` `NOT_YOURS` if the worker doesn't have this job at that moment, and change nothing.

## `retry(id, now)`

Gives a dead job all of its attempts again. Its `runAt` is now, and its next `attempt` is 1. Returns `true`, or `false` if there is no dead job with this `id`.

## `counts(now)`

Returns `{ waiting, running, done, dead }`. A job that can't be taken yet is waiting as well. Exactly 24 hours after a job was completed, it is forgotten and isn't counted any more. Dead jobs stay.

## What the document leaves open

The text of error messages, further fields of the returned objects, whether they are copies, and everything else that isn't mentioned here.
