// Runs work on the same key one after the other. Work on different keys isn't held up.
export function createLock() {
  const queue = new Map()

  return async function withLock(key, work) {
    const previous = queue.get(key)
    let done
    const own = new Promise((resolve) => (done = resolve))
    queue.set(key, own)
    await previous
    try {
      return await work()
    } finally {
      // Others may already be waiting behind this work, so only the last one tidies up.
      if (queue.get(key) === own) queue.delete(key)
      done()
    }
  }
}
