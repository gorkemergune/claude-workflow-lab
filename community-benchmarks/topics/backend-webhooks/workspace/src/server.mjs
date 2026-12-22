import { createServer } from 'node:http'
import { createApp } from './app.mjs'
import { createStore } from './store.mjs'

const app = createApp({ store: createStore(), secrets: (process.env.WEBHOOK_SECRETS ?? '').split(',').filter(Boolean) })

createServer(async (request, response) => {
  const parts = []
  for await (const part of request) parts.push(part)
  const { status, body } = await app.handle({ method: request.method, path: request.url, headers: request.headers, body: Buffer.concat(parts).toString('utf8') })
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
}).listen(Number(process.env.PORT ?? 3000))
