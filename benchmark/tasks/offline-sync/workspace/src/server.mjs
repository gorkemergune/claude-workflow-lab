import { fileURLToPath } from 'node:url'
import { createApp } from './app.mjs'

const file = process.env.DATA ?? fileURLToPath(new URL('../lists.json', import.meta.url))
const server = createApp({ file }).listen(process.env.PORT ?? 3000, '127.0.0.1', () => {
  console.log(`http://localhost:${server.address().port}`)
})
