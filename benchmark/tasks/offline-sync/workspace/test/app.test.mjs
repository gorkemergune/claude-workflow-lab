import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.mjs'

let folder, server
beforeEach(async () => {
  folder = mkdtempSync(path.join(tmpdir(), 'lists-'))
  const file = path.join(folder, 'lists.json')
  const users = ['ada', 'ben'].map((name) => ({ name, token: `token-of-${name}` }))
  const items = [{ id: 'i-1', text: 'Milk', done: false, due: null }]
  writeFileSync(file, JSON.stringify({ users, lists: [{ id: 'groceries', name: 'Groceries', owner: 'ada', members: [], items }] }))
  server = createApp({ file })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
})
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve))
  rmSync(folder, { recursive: true })
})

async function call(user, method, target, body) {
  const headers = { authorization: `Bearer token-of-${user}`, connection: 'close' }
  const response = await fetch(`http://127.0.0.1:${server.address().port}${target}`, { method, headers, body: body && JSON.stringify(body) })
  return { status: response.status, body: response.status === 204 ? null : await response.json() }
}

test('adds, changes, and deletes items', async () => {
  const added = await call('ada', 'POST', '/lists/groceries/items', { text: ' Bread ', due: '2027-03-01' })
  const { id } = added.body
  assert.deepEqual(added, { status: 201, body: { id, text: 'Bread', done: false, due: '2027-03-01' } })
  assert.deepEqual(await call('ada', 'PATCH', `/lists/groceries/items/${id}`, { done: true }), { status: 200, body: { id, text: 'Bread', done: true, due: '2027-03-01' } })
  assert.equal((await call('ada', 'DELETE', '/lists/groceries/items/i-1')).status, 204)
  assert.deepEqual((await call('ada', 'GET', '/lists/groceries/items')).body, [{ id, text: 'Bread', done: true, due: '2027-03-01' }])
})

test('members see a list, and others do not', async () => {
  assert.equal((await call('ben', 'GET', '/lists/groceries/items')).status, 404)
  assert.deepEqual((await call('ada', 'POST', '/lists/groceries/members', { name: 'ben' })).body, { members: ['ben'] })
  assert.deepEqual((await call('ben', 'GET', '/lists')).body, [{ id: 'groceries', name: 'Groceries', owner: 'ada', members: ['ben'] }])
  assert.equal((await call('ben', 'DELETE', '/lists/groceries')).status, 403)
  assert.equal((await call('ben', 'DELETE', '/lists/groceries/members/ben')).status, 204)
  assert.deepEqual((await call('ben', 'GET', '/lists')).body, [])
})

test('refuses what is malformed', async () => {
  for (const body of [{}, { text: '' }, { text: 'Eggs', done: 'yes' }, { text: 'Eggs', due: '2027-02-30' }]) {
    assert.equal((await call('ada', 'POST', '/lists/groceries/items', body)).status, 400)
  }
  assert.equal((await call('nobody', 'GET', '/lists')).status, 401)
})
