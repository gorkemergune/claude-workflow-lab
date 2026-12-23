// Renders local pages with an installed Chrome, Chromium, or Edge. It talks to the
// browser through a pipe, so no debugging port is open while a session runs.

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'

const LOCATIONS = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
}

export function findBrowser() {
  return [process.env.CHROME_PATH, ...(LOCATIONS[process.platform] ?? [])].find((file) => file && existsSync(file))
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }

// Serves one folder on this computer only. Links that lead out of the folder aren't
// followed, and pages can't load anything from elsewhere.
function serveFolder(folder) {
  const root = realpathSync(folder)
  const server = createServer((request, response) => {
    try {
      const file = realpathSync(path.join(root, decodeURIComponent(new URL(request.url, 'http://local').pathname)))
      if (!file.startsWith(root + path.sep) || !statSync(file).isFile()) throw new Error('outside the folder')
      response.writeHead(200, {
        'content-type': `${TYPES[path.extname(file)] ?? 'application/octet-stream'}; charset=utf-8`,
        'content-security-policy': "default-src 'self' 'unsafe-inline' data: blob:",
        'cache-control': 'no-store',
      })
      response.end(readFileSync(file))
    } catch {
      response.writeHead(404).end()
    }
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

export async function openBrowser(folder) {
  const program = findBrowser()
  if (!program) throw new Error('needs Chrome, Chromium, or Edge. Set CHROME_PATH if it is installed elsewhere')
  const profile = mkdtempSync(path.join(tmpdir(), 'browser-'))
  const server = await serveFolder(folder)
  const child = spawn(
    program,
    [
      '--headless',
      '--remote-debugging-pipe',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--disable-background-networking',
      '--disable-extensions',
      '--force-color-profile=srgb',
      // A scrollbar takes 15 pixels away, but only until the first screenshot. A page would
      // then pass or fail depending on whether pictures are taken.
      '--hide-scrollbars',
      '--font-render-hinting=none',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  )

  const waiting = new Map()
  const listeners = new Set()
  let nextId = 0
  let buffer = ''
  const stopped = (error) => {
    for (const { reject } of waiting.values()) reject(error)
    waiting.clear()
  }
  child.on('error', stopped)
  child.on('exit', () => stopped(new Error('the browser stopped')))
  child.stdio[3].on('error', () => {})
  child.stdio[4].setEncoding('utf8').on('data', (text) => {
    buffer += text
    const messages = buffer.split('\0')
    buffer = messages.pop()
    for (const message of messages.map((entry) => JSON.parse(entry))) {
      const call = waiting.get(message.id)
      waiting.delete(message.id)
      if (call) message.error ? call.reject(new Error(message.error.message)) : call.resolve(message.result)
      else for (const listener of [...listeners]) listener(message)
    }
  })
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId
      const timer = setTimeout(() => reject(new Error(`the browser didn't answer ${method}`)), 20_000)
      const settle = (done) => (value) => (clearTimeout(timer), done(value))
      waiting.set(id, { resolve: settle(resolve), reject: settle(reject) })
      child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`)
    })

  async function openPage(page, { width = 1280, height = 800, theme = 'light', motion = 'reduce', scale = 1, init } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    const call = (method, params) => send(method, params, sessionId)
    await call('Page.enable')
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
    await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: motion }] })
    // Requests that are still open. Streams stay open on purpose, so they don't count.
    const requests = new Set()
    let lastChange = Date.now()
    const watch = ({ sessionId: from, method, params }) => {
      if (from !== sessionId) return
      if (method === 'Network.requestWillBeSent' && !['EventSource', 'WebSocket'].includes(params.type)) requests.add(params.requestId)
      else if (['Network.loadingFinished', 'Network.loadingFailed'].includes(method)) requests.delete(params.requestId)
      else return
      lastChange = Date.now()
    }
    listeners.add(watch)
    await call('Network.enable')
    // A page may show its form before its data has arrived. On a slow computer, using it at
    // once would give another result than on a fast one.
    const quiet = async () => {
      for (const end = Date.now() + 5000; requests.size || Date.now() - lastChange < 200; await new Promise((resolve) => setTimeout(resolve, 25))) {
        if (Date.now() > end) return requests.clear() // It never ends, so don't wait for it again.
      }
    }
    if (init) await call('Page.addScriptToEvaluateOnNewDocument', { source: init }) // Runs before the page's own scripts.
    const loaded = new Promise((resolve) => {
      const listener = (message) => {
        if (message.sessionId !== sessionId || message.method !== 'Page.loadEventFired') return
        listeners.delete(listener)
        resolve()
      }
      listeners.add(listener)
      setTimeout(() => (listeners.delete(listener), resolve()), 10_000).unref()
    })
    await call('Page.navigate', { url: new URL(page, `http://127.0.0.1:${server.address().port}/`).href })
    await loaded

    const evaluate = async (script, ...values) => {
      await quiet()
      const expression = `(${script})(...${JSON.stringify(values)})`
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    }
    const press = async (key) => {
      const codes = { Tab: 9, Enter: 13, Escape: 27 }
      if (!(key in codes)) throw new Error(`can only press ${Object.keys(codes).join(', ')}`)
      const event = { key, code: key, windowsVirtualKeyCode: codes[key] }
      await call('Input.dispatchKeyEvent', { type: 'keyDown', ...event })
      await call('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
    }
    const screenshot = async () => {
      const size = await evaluate('() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })')
      const clip = { x: 0, y: 0, width, height: Math.min(Math.max(size.height, height), 6000), scale: 1 }
      const { data } = await call('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })
      return Buffer.from(data, 'base64')
    }
    // Waits until something appears, so that slow computers don't change a result.
    const waitFor = async (selector, timeout = 5000) => {
      const isThere = "(selector) => [...document.querySelectorAll(selector)].some((element) => element.checkVisibility())"
      for (const end = Date.now() + timeout; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 25))) if (await evaluate(isThere, selector)) return true
      return false
    }
    return { evaluate, press, screenshot, waitFor, close: () => (listeners.delete(watch), send('Target.closeTarget', { targetId })) }
  }

  const exited = new Promise((resolve) => child.once('exit', resolve).once('error', resolve))
  let closing
  const close = () => (closing ??= shutDown())
  async function shutDown() {
    send('Browser.close').catch(() => {})
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000)
    await exited
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  return { openPage, close }
}
