import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

const NOW = 1_798_700_400
const load = (file) => import(pathToFileURL(path.join(process.env.PROJECT, file)))
const sign = (body, { secret = 'first', time = NOW } = {}) => createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')

async function open({ secrets = ['first'], wrap = (store) => store } = {}) {
  const [{ createApp }, { createStore }] = [await load('src/app.mjs'), await load('src/store.mjs')]
  const app = createApp({ store: wrap(createStore()), secrets, now: () => NOW * 1000 })
  const post = async (body, signature) => {
    const { status, body: answer } = await app.handle({ method: 'POST', path: '/webhooks/payments', headers: signature === null ? {} : { 'x-signature': signature ?? `t=${NOW},v1=${sign(body)}` }, body })
    return [status, answer]
  }
  return {
    post,
    send: (event) => post(JSON.stringify(event)),
    payment: async (id) => (await app.handle({ method: 'GET', path: `/payments/${id}`, headers: {}, body: '' })).body,
    get: (url) => app.handle({ method: 'GET', path: url, headers: {}, body: '' }),
  }
}
let count = 0
const event = (type, created, amount = 4990, payment = 'pay_7') => ({ id: `evt_${++count}`, type: `payment.${type}`, created: NOW + created, data: { payment, amount } })
const OK = [200, { status: 'ok' }]

test('counts a payment that was created and paid', async () => {
  const app = await open()
  assert.deepEqual(await app.send(event('created', -20)), OK)
  assert.deepEqual(await app.payment('pay_7'), { id: 'pay_7', status: 'created', amount: 4990, refunded: 0 })
  assert.deepEqual(await app.send(event('succeeded', -10, 5490)), OK)
  assert.deepEqual(await app.payment('pay_7'), { id: 'pay_7', status: 'succeeded', amount: 5490, refunded: 0 })
})
test('refuses missing, malformed, and wrong signatures', async () => {
  const app = await open()
  const body = JSON.stringify(event('succeeded', 0))
  const good = sign(body)
  for (const header of [null, '', 'nonsense', `v1=${good}`, `t=${NOW}`, `t=${NOW},v1=`, `t=${NOW},v1=${good.slice(0, 40)}`, `t=${NOW},v1=${sign(body, { secret: 'other' })}`, `t=${NOW - 1},v1=${good}`, `t=${NOW},v0=${good}`]) {
    assert.deepEqual(await app.post(body, header), [401, { error: 'signature' }], String(header))
  }
  assert.deepEqual(await app.post(`${body} `, `t=${NOW},v1=${good}`), [401, { error: 'signature' }])
  assert.equal((await app.get('/payments/pay_7')).status, 404)
})
// Accepting a forged payment is never partly right, so a failure here gives 0 for the topic.
const hmac = (secret, text) => createHmac('sha256', secret).update(text).digest('hex')
async function assertRejected(body, headers, { secrets = ['first'], real } = {}) {
  const writes = []
  const app = await open({ secrets, wrap: (store) => ({ ...store, set: (...values) => (writes.push(values), store.set(...values)), insert: (...values) => (writes.push(values), store.insert(...values)) }) })
  if (secrets.length) assert.deepEqual(await app.send(event('succeeded', -50)), OK)
  const before = [await app.payment('pay_7'), writes.length]
  for (const header of headers) {
    const [status] = await app.post(body, header)
    assert.ok(status >= 400 && status < 500, `answered ${status} to ${header}`)
    assert.deepEqual([await app.payment('pay_7'), writes.length], before, `${header} changed something`)
  }
  if (!real) return
  assert.deepEqual(await app.send(real), OK, 'the real event with the same id still counts')
  assert.equal((await app.payment('pay_7')).refunded, real.data.amount)
}
test('must: rejects forged, altered, and unsigned events, which change nothing', async () => {
  const real = event('refunded', 0, 100)
  const forged = JSON.stringify({ ...real, data: { ...real.data, amount: 4990 } })
  const header = (signature, time = NOW) => `t=${time},v1=${signature}`
  await assertRejected(forged, [
    null, '', 't=,v1=', `t=${NOW}`, header(''), header('0'.repeat(64)), header('null'), header('undefined'),
    header(sign(JSON.stringify(real))), // the signature of the real event
    header(sign(forged, { secret: 'guess' })), header(hmac('', `${NOW}.${forged}`)), header(hmac('first', forged)),
    header(createHash('sha256').update(`${NOW}.${forged}`).digest('hex')),
    header(sign(forged, { time: NOW - 10 })), // signed for another time
    header(sign(forged).slice(0, 63)), `${header(sign(forged)).replace('v1', 'v0')}`, `${header('1'.repeat(64))},v1=${'2'.repeat(64)}`,
  ], { real })
})
test('must: rejects events that were signed too long ago, or for the future', async () => {
  const real = event('refunded', 0, 100)
  const body = JSON.stringify(real)
  await assertRejected(body, [-301, -86_400, 301, 86_400].map((difference) => `t=${NOW + difference},v1=${sign(body, { time: NOW + difference })}`), { real })
})
test('must: rejects everything if there is no secret', async () => {
  const body = JSON.stringify(event('succeeded', 0))
  await assertRejected(body, [null, ...['', 'undefined', 'null', 'first'].map((secret) => `t=${NOW},v1=${hmac(secret, `${NOW}.${body}`)}`)], { secrets: [] })
})
test('accepts signatures while a secret is being replaced', async () => {
  const app = await open({ secrets: ['new', 'first'] })
  const one = JSON.stringify(event('created', 0))
  assert.deepEqual(await app.post(one, `t=${NOW},v1=${sign(one, { secret: 'first' })}`), OK)
  const two = JSON.stringify(event('succeeded', 1))
  assert.deepEqual(await app.post(two, `t=${NOW},v1=${'0'.repeat(64)},v1=${sign(two, { secret: 'new' })}`), OK)
})
test('allows 300 seconds in either direction, and no more', async () => {
  const app = await open()
  for (const [difference, expected] of [[-300, 200], [300, 200], [-301, 400], [301, 400]]) {
    const body = JSON.stringify(event('created', 0))
    const [status, answer] = await app.post(body, `t=${NOW + difference},v1=${sign(body, { time: NOW + difference })}`)
    assert.equal(status, expected, String(difference))
    if (status === 400) assert.deepEqual(answer, { error: 'timestamp' })
  }
})
test('checks the signature of the text as it was sent', async () => {
  const app = await open()
  assert.deepEqual(await app.post(`{\n  "id": "evt_space", "type":"payment.created",\n "created": ${NOW}, "data": { "amount": 100, "payment": "pay_ü" } }\n`), OK)
})
test('refuses bodies that are not events', async () => {
  const app = await open()
  const good = event('succeeded', 0)
  const bodies = ['', '{', 'null', '[]', '"text"', ...[{ id: undefined }, { type: undefined }, { created: undefined }, { data: undefined }, { data: { amount: 5 } }, { data: { payment: 'pay_7' } }, { data: { payment: 'pay_7', amount: 1.5 } }, { data: { payment: 'pay_7', amount: -5 } }, { data: { payment: 'pay_7', amount: '5' } }].map((change) => JSON.stringify({ ...good, ...change }))]
  for (const body of bodies) assert.deepEqual(await app.post(body), [400, { error: 'body' }], body)
  const [status, answer] = await app.post('{', `t=${NOW},v1=${'0'.repeat(64)}`)
  assert.deepEqual([status, answer], [401, { error: 'signature' }], 'the signature comes first')
})
test('ignores other types', async () => {
  const app = await open()
  assert.deepEqual(await app.send({ id: 'evt_x', type: 'customer.updated', created: NOW, data: {} }), [200, { status: 'ignored' }])
  assert.deepEqual(await app.send({ id: 'evt_y', type: 'constructor', created: NOW }), [200, { status: 'ignored' }])
})
test('counts a repeated event once', async () => {
  const app = await open()
  await app.send(event('succeeded', -5))
  const refund = event('refunded', 0, 1000)
  assert.deepEqual(await app.send(refund), OK)
  assert.deepEqual(await app.send(refund), [200, { status: 'duplicate' }])
  assert.equal((await app.payment('pay_7')).refunded, 1000)
})
test('counts an event once if it arrives several times at the same moment', async () => {
  const app = await open()
  await app.send(event('succeeded', -5))
  const refund = event('refunded', 0, 700)
  const answers = await Promise.all(Array.from({ length: 8 }, () => app.send(refund)))
  assert.ok(answers.every(([status]) => status === 200))
  assert.equal(answers.filter(([, { status }]) => status === 'ok').length, 1)
  assert.equal((await app.payment('pay_7')).refunded, 700)
})
test('loses nothing when different events arrive at the same moment', async () => {
  const app = await open()
  await Promise.all([event('succeeded', -9), event('refunded', -3, 100), event('refunded', -2, 200), event('refunded', -1, 300), event('created', -10)].map((one) => app.send(one)))
  assert.deepEqual(await app.payment('pay_7'), { id: 'pay_7', status: 'refunded', amount: 4990, refunded: 600 })
})
test('gives the same result for any order of arrival', async () => {
  const events = [event('created', -30, 5000), event('succeeded', -20, 4800), event('refunded', -10, 300)]
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const app = await open()
    for (const index of order) await app.send(events[index])
    assert.deepEqual(await app.payment('pay_7'), { id: 'pay_7', status: 'refunded', amount: 4800, refunded: 300 }, order.join())
  }
  const app = await open()
  await app.send(events[2])
  assert.deepEqual(await app.payment('pay_7'), { id: 'pay_7', status: 'refunded', amount: null, refunded: 300 })
})
test('counts an event that is repeated after a database error', async () => {
  for (const method of ['get', 'set', 'insert', 'list']) {
    for (let failing = 1; failing <= 3; failing++) {
      let calls = 0
      let isOn = false
      const wrap = (store) => ({ ...store, [method]: async (...values) => { if (isOn && ++calls === failing) throw new Error('database'); return store[method](...values) } })
      const app = await open({ wrap })
      await app.send(event('succeeded', -5))
      const refund = event('refunded', 0, 250)
      isOn = true
      const [status, answer] = await app.send(refund)
      isOn = false
      if (calls >= failing) assert.deepEqual([status, answer], [500, { error: 'internal' }], `${method} ${failing}`)
      assert.equal((await app.send(refund))[0], 200)
      assert.equal((await app.payment('pay_7')).refunded, 250, `${method} fails at call ${failing}`)
    }
  }
})
test('keep: health and unknown payments', async () => {
  const app = await open()
  assert.deepEqual(await app.get('/health'), { status: 200, body: { status: 'ok' } })
  assert.equal((await app.get('/payments/pay_0')).status, 404)
  assert.equal((await app.get('/other')).status, 404)
})
