import { setTimeout as wait } from 'node:timers/promises'

const ATTEMPTS = 5

// Saves batches as they come in, several at the same time.
export async function saveAll(batches, shop, { parallel, pause, log }) {
  const running = new Set()
  for await (const batch of batches) {
    const saving = saveBatch(batch, shop, { pause, log }).finally(() => running.delete(saving))
    running.add(saving)
    if (running.size >= parallel) await Promise.race(running)
  }
  await Promise.all(running)
}

async function saveBatch(batch, shop, { pause, log }) {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await shop.save(batch)
    } catch (error) {
      if (error.code !== 'BUSY') throw error
      log(`The shop is busy (attempt ${attempt})`)
      await wait(pause)
    }
  }
  log(`Gave up on ${batch.length} products`)
}
