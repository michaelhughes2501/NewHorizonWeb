// Pure helpers behind the screens folded in from the older new-horizon and
// new-horizon-main phone apps: community feed, message safety, common ground
// and the Find help screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePost, filterPosts, likeCountOf, toggleSetMember, POST_CATEGORIES } from '../src/feed.js'
import { detectScam, validateOutgoingMessage, pickStarters, MESSAGE_MAX } from '../src/safety.js'
import { sharedInterests, compatibility, commonGroundText } from '../src/match.js'
import { detectTopic, categoryFor, isSafeResourceUrl, RESOURCE_CATEGORIES } from '../src/resources.js'

test('posts are checked before sending', () => {
  assert.match(validatePost({ title: 'Hi', content: 'long enough body' }), /title/)
  assert.match(validatePost({ title: 'A real title', content: 'short' }), /at least/)
  assert.match(validatePost({ title: 'A real title', content: 'long enough body', category: 'Nope' }), /topic/)
  assert.equal(validatePost({ title: 'A real title', content: 'long enough body', category: POST_CATEGORIES[0] }), null)
})

test('feed filter, like count and liked set', () => {
  const posts = [{ id: 1, category: 'Jobs', likes: 2 }, { id: 2 }]
  assert.equal(filterPosts(posts, 'All').length, 2)
  assert.deepEqual(filterPosts(posts, 'Story').map((p) => p.id), [2])
  assert.deepEqual(filterPosts(null, 'Jobs'), [])
  assert.equal(likeCountOf(posts[0], true), 3)
  assert.equal(likeCountOf(posts[1], false), 0)
  const s = toggleSetMember(new Set(), 1)
  assert.ok(s.has(1))
  assert.ok(!toggleSetMember(s, 1).has(1))
})

test('message safety warns on common scams and checks length', () => {
  assert.equal(detectScam('text me on whatsapp').flagged, true)
  assert.equal(detectScam('can you send me money for the bus').flagged, true)
  assert.equal(detectScam('Congrats on the new job!').flagged, false)
  assert.ok(validateOutgoingMessage('   '))
  assert.ok(validateOutgoingMessage('x'.repeat(MESSAGE_MAX + 1)))
  assert.equal(validateOutgoingMessage('hello'), null)
  const starters = pickStarters(3, () => 0)
  assert.equal(starters.length, 3)
  assert.equal(new Set(starters).size, 3)
})

test('common ground uses only shared interests and state', () => {
  assert.deepEqual(sharedInterests(['Cooking', 'Music'], ['music', 'art']), ['Music'])
  assert.equal(compatibility({ interests: ['a', 'b'], state: 'CO' }, { interests: ['A', 'B'], state: 'co' }).score, 40)
  assert.equal(commonGroundText({ interests: [] }, { interests: ['x'] }), '')
  assert.equal(commonGroundText({ interests: ['Music'] }, { interests: ['music'] }), 'You both like Music')
})

test('find help routes a question to a topic and only opens https links', () => {
  assert.equal(detectTopic('I feel hopeless'), 'mental_health')
  assert.equal(detectTopic('need a job interview'), 'jobs')
  assert.equal(detectTopic('hello'), 'general')
  assert.ok(categoryFor('housing'))
  assert.equal(categoryFor('nope'), null)
  for (const c of RESOURCE_CATEGORIES) for (const r of c.resources || c.items || []) assert.ok(isSafeResourceUrl(r.url), r.url)
  assert.equal(isSafeResourceUrl('javascript:alert(1)'), false)
})
