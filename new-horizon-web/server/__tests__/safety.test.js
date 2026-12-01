// Account deletion, blocking, reports, push tokens and the content filter:
// the pieces the App Store and Google Play need before review.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, fakeDb, ME, OTHER } from './helpers.js'
import { createContentFilter } from '../content-filter.js'

test('deleting an account needs an explicit confirm', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  const r = await app.call('/api/me', { method: 'DELETE', body: {} })
  await app.close()
  assert.equal(r.status, 400)
  assert.ok(!db.calls.some((c) => c.text.startsWith('delete from neon_auth')))
})

test('deleting an account removes the sign-in for the signed-in member only, and their photos', async () => {
  const deleted = []
  const db = fakeDb([[/delete from neon_auth."user"/, (params) => (params[0] === ME ? [{}] : [])]])
  const app = await startApp({ db, storage: { deleteAvatars: async (id) => deleted.push(id) } })
  const r = await app.call('/api/me', { method: 'DELETE', body: { confirm: 'DELETE', id: OTHER } })
  await app.close()
  assert.equal(r.status, 204)
  const del = db.calls.find((c) => c.text.startsWith('delete from neon_auth'))
  assert.deepEqual(del.params, [ME])
  assert.deepEqual(deleted, [ME])
  assert.ok(!db.calls.some((c) => c.text.startsWith('delete from profiles')))
})

test('a member with no Neon Auth row still has their profile removed', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  const r = await app.call('/api/me', { method: 'DELETE', body: { confirm: 'DELETE' } })
  await app.close()
  assert.equal(r.status, 204)
  assert.deepEqual(db.calls.find((c) => c.text.startsWith('delete from profiles')).params, [ME])
})

test('blocking stores a blocked connection and drops likes both ways', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  const r = await app.call('/api/blocks', { method: 'POST', body: { userId: OTHER } })
  const self = await app.call('/api/blocks', { method: 'POST', body: { userId: ME } })
  await app.close()
  assert.equal(r.status, 201)
  assert.equal(self.status, 400)
  const insert = db.calls.find((c) => c.text.startsWith('insert into connections'))
  assert.deepEqual(insert.params, [ME, OTHER])
  assert.match(insert.text, /'blocked'/)
  assert.ok(db.calls.some((c) => c.text.startsWith('delete from profile_likes')))
})

test('unblocking only removes a block the member made', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  await app.call(`/api/blocks/${OTHER}`, { method: 'DELETE' })
  await app.close()
  const del = db.calls.find((c) => c.text.startsWith('delete from connections'))
  assert.match(del.text, /requester_id = \$1 and recipient_id = \$2 and status = 'blocked'/)
  assert.deepEqual(del.params, [ME, OTHER])
})

test('a blocked pair cannot message, and their thread reads as empty', async () => {
  const db = fakeDb([
    [/select id from profiles where id = \$1 and not is_banned/, [{ id: OTHER }]],
    [/select 1 from connections where status = 'blocked'/, [{ '?column?': 1 }]],
  ])
  const app = await startApp({ db })
  const send = await app.call('/api/messages', { method: 'POST', body: { recipientId: OTHER, content: 'hi' } })
  const thread = await app.call(`/api/messages/${OTHER}`)
  await app.close()
  assert.equal(send.status, 403)
  assert.deepEqual(thread.body, [])
  assert.ok(!db.calls.some((c) => c.text.startsWith('insert into messages')))
})

test('community, profiles, conversations and posts leave out blocked members', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  await app.call('/api/community')
  await app.call(`/api/profiles/${OTHER}`)
  await app.call('/api/conversations')
  await app.call('/api/posts')
  await app.close()
  for (const re of [/from profiles p where p.public_profile/, /p.id = \$1 and p.public_profile/, /from conversations c/, /from blog_posts b/]) {
    const call = db.calls.find((c) => re.test(c.text))
    assert.ok(call, `no query matched ${re}`)
    assert.match(call.text, /bc.status = 'blocked'/)
    assert.ok(call.params.includes(ME))
  }
})

test('reports go in as the signed-in member, for a user, post or message', async () => {
  const db = fakeDb([[/insert into reports/, [{ id: 'r1', status: 'pending' }]]])
  const app = await startApp({ db })
  const ok = await app.call('/api/reports', { method: 'POST', body: { targetType: 'message', targetId: OTHER, reason: 'Harassing me', reporterId: OTHER } })
  const badType = await app.call('/api/reports', { method: 'POST', body: { targetType: 'profile', targetId: OTHER, reason: 'Harassing me' } })
  const short = await app.call('/api/reports', { method: 'POST', body: { targetType: 'user', targetId: OTHER, reason: 'bad' } })
  await app.close()
  assert.equal(ok.status, 201)
  const insert = db.calls.find((c) => c.text.startsWith('insert into reports'))
  assert.match(insert.text, /reported_msg/)
  assert.deepEqual(insert.params, [ME, OTHER, 'Harassing me', null])
  assert.equal(badType.status, 400)
  assert.equal(short.status, 400)
})

test('push tokens are saved for the signed-in member', async () => {
  const db = fakeDb()
  const app = await startApp({ db })
  const r = await app.call('/api/push-tokens', { method: 'POST', body: { token: 'ExponentPushToken[abc]', platform: 'ios' } })
  const bad = await app.call('/api/push-tokens', { method: 'POST', body: { token: 'x', platform: 'desktop' } })
  await app.close()
  assert.equal(r.status, 204)
  assert.equal(bad.status, 400)
  assert.deepEqual(db.calls.find((c) => c.text.startsWith('insert into push_tokens')).params, [ME, 'ExponentPushToken[abc]', 'ios'])
})

test('the content filter blocks listed words in posts and messages', async () => {
  const db = fakeDb([[/select id from profiles where id = \$1 and not is_banned/, [{ id: OTHER }]]])
  const app = await startApp({ db, env: { BLOCKED_TERMS: 'badword, worse thing' } })
  const msg = await app.call('/api/messages', { method: 'POST', body: { recipientId: OTHER, content: 'you BADWORD' } })
  const post = await app.call('/api/posts', { method: 'POST', body: { title: 'A worse thing here', content: 'long enough body text' } })
  await app.close()
  assert.equal(msg.status, 400)
  assert.equal(post.status, 400)
  assert.ok(!db.calls.some((c) => c.text.startsWith('insert into messages') || c.text.startsWith('insert into blog_posts')))
})

test('the content filter matches whole words only and does nothing when unset', () => {
  const allow = createContentFilter({ BLOCKED_TERMS: 'ass' })
  assert.equal(allow('a class assignment'), true)
  assert.equal(allow('what an ass'), false)
  assert.equal(createContentFilter({})('anything at all'), true)
})
