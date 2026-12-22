import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApp } from '../src/app.mjs'
import { createStore } from '../src/store.mjs'

const get = (path) => createApp({ store: createStore(), secrets: ['test'] }).handle({ method: 'GET', path, headers: {}, body: '' })

test('says that it is running', async () => assert.deepEqual(await get('/health'), { status: 200, body: { status: 'ok' } }))
test("doesn't know every payment", async () => assert.equal((await get('/payments/pay_0')).status, 404))
