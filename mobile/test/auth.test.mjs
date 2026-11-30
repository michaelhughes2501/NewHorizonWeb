import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAuth, jwtExpiry } from '../src/auth.js'

const AUTH = 'https://auth.example/neondb/auth'
const jwtFor = (expSeconds) => `h.${Buffer.from(JSON.stringify({ sub: 'u1', exp: expSeconds })).toString('base64url')}.s`

function fakeFetch(routes) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url, init })
    const path = url.replace(AUTH, '')
    const r = routes[path] || { status: 404, body: {} }
    const out = typeof r === 'function' ? r(init) : r
    return {
      ok: out.status < 300,
      status: out.status,
      headers: { get: (k) => (out.headers || {})[k.toLowerCase()] ?? null },
      json: async () => out.body,
    }
  }
  return { impl, calls }
}

test('jwtExpiry reads exp in milliseconds', () => {
  assert.equal(jwtExpiry(jwtFor(1000)), 1_000_000)
  assert.equal(jwtExpiry('not-a-jwt'), 0)
})

test('sign-in posts to Neon Auth with a trusted origin and cookies, then gets a JWT', async () => {
  const token = jwtFor(Math.floor(Date.now() / 1000) + 900)
  const { impl, calls } = fakeFetch({
    '/sign-in/email': { status: 200, body: { user: { id: 'u1' } } },
    '/token': { status: 200, body: { token } },
  })
  const auth = createAuth({ authUrl: AUTH, fetchImpl: impl })
  const user = await auth.signIn(' a@b.co ', 'pw')
  assert.equal(user.id, 'u1')
  assert.equal(await auth.getToken(), token)
  const signIn = calls[0]
  assert.equal(signIn.init.method, 'POST')
  assert.equal(signIn.init.headers.Origin, 'https://localhost')
  assert.equal(signIn.init.credentials, 'include')
  assert.deepEqual(JSON.parse(signIn.init.body), { email: 'a@b.co', password: 'pw' })
  assert.equal(calls.length, 2) // the cached JWT is reused
})

test('a wrong password shows the server message', async () => {
  const { impl } = fakeFetch({ '/sign-in/email': { status: 401, body: { message: 'Invalid email or password' } } })
  const auth = createAuth({ authUrl: AUTH, fetchImpl: impl })
  await assert.rejects(() => auth.signIn('a@b.co', 'x'), /Invalid email or password/)
})

test('falls back to the set-auth-jwt header from get-session', async () => {
  const token = jwtFor(Math.floor(Date.now() / 1000) + 900)
  const { impl } = fakeFetch({
    '/token': { status: 404, body: null },
    '/get-session': { status: 200, body: { session: {} }, headers: { 'set-auth-jwt': token } },
  })
  const auth = createAuth({ authUrl: AUTH, fetchImpl: impl })
  assert.equal(await auth.getToken(), token)
})

test('refreshes the JWT a minute before it expires, and is null when signed out', async () => {
  let clock = 1_000_000_000
  let n = 0
  const { impl } = fakeFetch({ '/token': () => ({ status: 200, body: { token: jwtFor(clock / 1000 + 120 + n++) } }) })
  const auth = createAuth({ authUrl: AUTH, fetchImpl: impl, now: () => clock })
  const first = await auth.getToken()
  clock += 30_000
  assert.equal(await auth.getToken(), first)
  clock += 40_000
  assert.notEqual(await auth.getToken(), first)

  const out = fakeFetch({ '/token': { status: 401, body: {} }, '/get-session': { status: 200, body: null } })
  assert.equal(await createAuth({ authUrl: AUTH, fetchImpl: out.impl }).getToken(), null)
})

test('sign-up reports when email verification holds back the session', async () => {
  const { impl } = fakeFetch({
    '/sign-up/email': { status: 200, body: { user: { id: 'u2' } } },
    '/token': { status: 401, body: {} },
    '/get-session': { status: 200, body: null },
  })
  const auth = createAuth({ authUrl: AUTH, fetchImpl: impl })
  assert.deepEqual(await auth.signUp({ name: 'Sam', email: 's@x.co', password: 'pw' }), { user: { id: 'u2' }, signedIn: false })
})
