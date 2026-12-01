import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from '../src/api.js'

function setup(respond = () => ({ status: 200, body: {} }), token = 'jwt') {
  const calls = []
  let signedOut = 0
  const api = createApi({
    baseUrl: 'https://nh.example/api',
    getToken: async () => token,
    onSignedOut: () => signedOut++,
    fetchImpl: async (url, init) => {
      calls.push({ url, init })
      const r = respond(url, init)
      return { ok: r.status < 300, status: r.status, json: async () => r.body }
    },
  })
  return { api, calls, signedOut: () => signedOut }
}

test('requests carry the bearer token', async () => {
  const { api, calls } = setup()
  await api.me()
  assert.equal(calls[0].url, 'https://nh.example/api/me')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer jwt')
})

test('account deletion sends the confirm the server requires', async () => {
  const { api, calls } = setup(() => ({ status: 204 }))
  assert.equal(await api.deleteAccount(), null)
  assert.equal(calls[0].init.method, 'DELETE')
  assert.deepEqual(JSON.parse(calls[0].init.body), { confirm: 'DELETE' })
})

test('report and block hit the safety routes', async () => {
  const { api, calls } = setup(() => ({ status: 201, body: {} }))
  await api.report('message', 'm1', 'Harassing me', '')
  await api.block('u2')
  await api.unblock('u2')
  assert.deepEqual(JSON.parse(calls[0].init.body), { targetType: 'message', targetId: 'm1', reason: 'Harassing me', details: null })
  assert.equal(calls[1].url, 'https://nh.example/api/blocks')
  assert.equal(calls[2].url, 'https://nh.example/api/blocks/u2')
  assert.equal(calls[2].init.method, 'DELETE')
})

test('no token or a 401 signs the member out', async () => {
  const none = setup(undefined, null)
  await assert.rejects(() => none.api.me(), /sign in/)
  assert.equal(none.signedOut(), 1)
  const expired = setup(() => ({ status: 401, body: { message: 'Your session has expired.' } }))
  await assert.rejects(() => expired.api.me(), /expired/)
  assert.equal(expired.signedOut(), 1)
})

test('community skips the All filter and encodes the state', async () => {
  const { api, calls } = setup(() => ({ status: 200, body: [] }))
  await api.community('All')
  await api.community('TX')
  assert.equal(calls[0].url, 'https://nh.example/api/community')
  assert.equal(calls[1].url, 'https://nh.example/api/community?state=TX')
})
