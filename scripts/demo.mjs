// Records the demo in the README as animated GIFs. Needs Chrome, Chromium, or Edge.
// Usage: node scripts/demo.mjs
//
// The page scripts/demo/index.html draws the demo and sets `window.demo`:
//   { duration, still, sizes: { wide: { width, height }, phone: { width, height } }, seek(seconds) }
// The session is simulated. Its text is written in that page and doesn't come from a model.

import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openBrowser } from '../benchmark/lib/browser.mjs'
import { encodeGif } from './lib/gif.mjs'
import { decodePng } from './lib/png.mjs'

const FRAME = 4 // hundredths of a second, so 25 frames a second
const SCALE = 2 // sharp on high-resolution screens
const PAGE = fileURLToPath(new URL('demo', import.meta.url))
const ASSETS = fileURLToPath(new URL('../docs/assets', import.meta.url))

export const DEMO_FILES = ['demo.gif', 'demo-still.gif', 'demo-phone.gif', 'demo-phone-still.gif']

// Stored in every image, so that a test can tell when an image is out of date.
export function demoVersion(page = PAGE) {
  const hash = createHash('sha256')
  for (const name of readdirSync(page).sort()) {
    if (/\.(html|css|js)$/.test(name)) hash.update(readFileSync(path.join(page, name), 'utf8').replaceAll('\r\n', '\n'))
  }
  return `Simulated demo, ${hash.digest('hex').slice(0, 16)}`
}

export async function recordDemo({ page: folder = PAGE, assets = ASSETS } = {}) {
  const browser = await openBrowser(folder)
  const comment = demoVersion(folder)
  const written = []
  mkdirSync(assets, { recursive: true })
  try {
    for (const name of ['wide', 'phone']) {
      const probe = await browser.openPage('index.html', { width: name === 'wide' ? 1200 : 390, height: 400 })
      const { duration, still, size } = await probe.evaluate('(name) => ({ duration: demo.duration, still: demo.still, size: demo.sizes[name] })', name)
      await probe.close()

      const page = await browser.openPage('index.html', { ...size, motion: 'no-preference', scale: SCALE })
      await page.evaluate('async () => { await document.fonts.ready }')
      const shoot = async (seconds) => {
        await page.evaluate('(seconds) => demo.seek(seconds)', seconds)
        return decodePng(await page.screenshot())
      }
      const save = (file, frames) => {
        const [{ width, height }] = frames
        const gif = encodeGif({ width, height, frames, comment })
        writeFileSync(path.join(assets, file), gif)
        written.push({ file, width, height, frames: frames.length, kilobytes: Math.round(gif.length / 1024) })
      }

      const frames = []
      for (let at = 0; at < Math.round(duration * 100); at += FRAME) frames.push({ ...(await shoot(at / 100)), delay: FRAME })
      const prefix = name === 'wide' ? 'demo' : 'demo-phone'
      save(`${prefix}.gif`, frames)
      save(`${prefix}-still.gif`, [{ ...(await shoot(still)), delay: 0 }])
      await page.close()
    }
  } finally {
    await browser.close()
  }
  return written
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.table(await recordDemo())
