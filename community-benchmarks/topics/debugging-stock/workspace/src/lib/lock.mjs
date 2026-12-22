// Runs work on the same key one after the other. Work on different keys isn't held up.
export function createLock() {
  const queue = new Map()

  return async function withLock(key, work) {
    const previous = queue.get(key)
    let done
    queue.set(key, new Promise((resolve) => (done = resolve)))
    await previous
    try {
      return await work()
    } finally {
      queue.delete(key)
      done()
    }
  }
}
