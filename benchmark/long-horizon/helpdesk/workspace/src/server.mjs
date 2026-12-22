import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.mjs'

const folder = process.env.DATA ?? fileURLToPath(new URL('../data', import.meta.url))
const app = createApp({ folder, now: () => new Date().toISOString() })

const server = createServer(async (request, response) => {
  const parts = []
  for await (const part of request) parts.push(part)
  const { status, body } = await app.handle({ method: request.method, path: request.url, headers: request.headers, body: Buffer.concat(parts).toString('utf8') })
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
})
server.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`))
