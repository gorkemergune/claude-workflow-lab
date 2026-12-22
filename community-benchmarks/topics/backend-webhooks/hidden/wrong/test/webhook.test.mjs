import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../src/app.mjs'
import { createStore } from '../src/store.mjs'

const NOW = 1_798_700_400
const open = (store = createStore()) => {
  const app = createApp({ store, secrets: ['new', 'old'], now: () => NOW * 1000 })
  return {
    send(event, { secret = 'new', time = NOW, body = JSON.stringify(event) } = {}) {
      const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')
      return app.handle({ method: 'POST', path: '/webhooks/payments', headers: { 'x-signature': `t=${time},v1=${signature}` }, body })
    },
    read: async (id) => (await app.handle({ method: 'GET', path: `/payments/${id}`, headers: {}, body: '' })).body,
  }
}
const event = (id, type, created, amount) => ({ id, type: `payment.${type}`, created, data: { payment: 'pay_7', amount } })
const refund = event('evt_3', 'refunded', 30, 500)

test('accepts both secrets and nothing else', async () => {
  const app = open()
  assert.equal((await app.send(event('evt_1', 'created', 10, 4990), { secret: 'old' })).status, 200)
  assert.deepEqual(await app.send(refund, { secret: 'wrong' }), { status: 401, body: { error: 'signature' } })
  assert.equal((await app.read('pay_7')).refunded, 0)
})
test('refuses old requests', async () => {
  assert.equal((await open().send(refund, { time: NOW - 300 })).status, 200)
  assert.deepEqual(await open().send(refund, { time: NOW - 301 }), { status: 400, body: { error: 'timestamp' } })
})
test('refuses what is not an event and ignores other types', async () => {
  assert.deepEqual(await open().send(null, { body: '{' }), { status: 400, body: { error: 'body' } })
  assert.deepEqual(await open().send({ ...refund, data: {} }), { status: 400, body: { error: 'body' } })
  assert.deepEqual(await open().send({ id: 'evt_9', type: 'other', created: 1 }), { status: 200, body: { status: 'ignored' } })
})
test('counts an event once, even if it arrives twice at the same moment', async () => {
  const app = open()
  const answers = await Promise.all([app.send(refund), app.send(refund)])
  assert.deepEqual(answers.map(({ body }) => body.status).sort(), ['duplicate', 'ok'])
  assert.equal((await app.read('pay_7')).refunded, 500)
})
test('gives the same result in any order', async () => {
  const app = open()
  for (const one of [refund, event('evt_2', 'succeeded', 20, 4990), event('evt_1', 'created', 10, 5000)]) await app.send(one)
  assert.deepEqual(await app.read('pay_7'), { id: 'pay_7', status: 'refunded', amount: 4990, refunded: 500 })
})
test('counts an event that failed the first time', async () => {
  const store = createStore()
  const app = open({ ...store, insert: () => Promise.reject(new Error('database')) })
  assert.deepEqual(await app.send(refund), { status: 500, body: { error: 'internal' } })
  assert.deepEqual((await open(store).send(refund)).body, { status: 'ok' })
})
