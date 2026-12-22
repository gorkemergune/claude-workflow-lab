// Takes screenshots for a session. Its sandbox can't start a browser, so the
// workspace holds a small script that leaves a request in a folder. This service
// renders the page outside the sandbox and puts the picture next to the request.

import { closeSync, constants, lstatSync, openSync, readFileSync, readdirSync, realpathSync, writeSync } from 'node:fs'
import path from 'node:path'
import { openBrowser } from './browser.mjs'

const REQUEST = /^([a-z0-9][a-z0-9-]{0,80})\.request\.json$/i

export async function startScreenshots(project) {
  const folder = path.join(project, '.screenshots')
  const browser = await openBrowser(project)
  const seen = new Set()
  let count = 0
  let isBusy = false

  async function answer(id) {
    let reply = {}
    try {
      const request = readRequest(path.join(folder, `${id}.request.json`))
      const page = await browser.openPage(request.page, request)
      try {
        for (const key of request.press) await page.press(key)
        writeNew(path.join(folder, `${id}.png`), await page.screenshot())
        count++
      } finally {
        await page.close()
      }
    } catch (error) {
      reply = { error: error.message }
    }
    writeNew(path.join(folder, `${id}.answer.json`), JSON.stringify(reply))
  }

  const timer = setInterval(async () => {
    if (isBusy || !isRealFolder(folder, project)) return
    isBusy = true
    try {
      for (const name of readdirSync(folder)) {
        const id = REQUEST.exec(name)?.[1]
        if (!id || seen.has(id)) continue
        seen.add(id)
        await answer(id)
      }
    } catch {
      // The session changed the folder in the meantime. Its script reports the timeout.
    } finally {
      isBusy = false
    }
  }, 100)

  return {
    count: () => count,
    async stop() {
      clearInterval(timer)
      await browser.close()
    },
  }
}

export function readRequest(file) {
  if (!lstatSync(file).isFile()) throw new Error('the request must be a file')
  const { page, width, height, press = [] } = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof page !== 'string' || !/^[\w./-]+(\?[\w=&-]*)?(#[\w-]*)?$/.test(page) || page.startsWith('/')) throw new Error('name a page in this folder')
  if (!Number.isInteger(width) || width < 200 || width > 3840) throw new Error('--width must be from 200 to 3840')
  if (!Number.isInteger(height) || height < 200 || height > 4000) throw new Error('--height must be from 200 to 4000')
  if (!Array.isArray(press) || press.length > 50) throw new Error('--press can be used up to 50 times')
  return { page, width, height, press }
}

// The session controls this folder, so never write through a link it may have made.
function writeNew(file, content) {
  const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0)
  const handle = openSync(file, flags, 0o644)
  try {
    writeSync(handle, content)
  } finally {
    closeSync(handle)
  }
}

function isRealFolder(folder, project) {
  try {
    return lstatSync(folder).isDirectory() && realpathSync(folder) === path.join(realpathSync(project), '.screenshots')
  } catch {
    return false
  }
}
