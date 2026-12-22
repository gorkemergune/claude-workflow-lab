import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.mjs'

const web = fileURLToPath(new URL('../web/', import.meta.url))
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' }
const localTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
const app = createApp({ file: process.env.BOOKINGS ?? 'bookings.json', now: () => process.env.NOW ?? localTime() })

const server = createServer(async (request, response) => {
  try {
    if (request.url.startsWith('/api/')) {
      const parts = []
      for await (const part of request) parts.push(part)
      const { status, body } = await app.handle({ method: request.method, path: request.url, headers: request.headers, body: Buffer.concat(parts).toString('utf8') })
      response.writeHead(status, { 'content-type': 'application/json' }).end(body === undefined ? undefined : JSON.stringify(body))
      return
    }
    const name = path.normalize(decodeURIComponent(new URL(request.url, 'http://local').pathname)).replace(/^\/$/, '/index.html')
    const content = await readFile(path.join(web, name))
    response.writeHead(200, { 'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream' }).end(content)
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500).end()
  }
})
server.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`))
