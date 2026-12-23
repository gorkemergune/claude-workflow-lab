import { setTimeout as wait } from 'node:timers/promises'

const ATTEMPTS = 5
const WORTH_REPEATING = ['BUSY', 'TIMEOUT']

// Saves all batches, several at the same time. Resolves when every one of them is saved, and
// rejects if one can't be saved.
export async function saveAll(batches, shop, { parallel, pause, log }) {
  const waiting = [...batches]
  const worker = async () => {
    while (waiting.length) await saveBatch(waiting.shift(), shop, { pause, log })
  }
  await Promise.all(Array.from({ length: parallel }, worker))
}

async function saveBatch(batch, shop, { pause, log }) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await shop.save(batch)
    } catch (error) {
      if (!WORTH_REPEATING.includes(error.code) || attempt === ATTEMPTS) throw error
      log(`Saving failed with ${error.code} (attempt ${attempt})`)
      await wait(pause)
    }
  }
}
