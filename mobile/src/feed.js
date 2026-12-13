// Community feed helpers for the phone app (the "Community" tab).
// Limits mirror POST /api/posts in new-horizon-web/server/api.js, so a member
// sees the problem before the server turns the post away.
// Must match blog_posts_category_check in new-horizon-web/neon/migrations/001_baseline.sql.
export const POST_CATEGORIES = ['Story', 'Jobs', 'Legal', 'Mental Health', 'Business', 'Resource']
export const FEED_FILTERS = ['All', ...POST_CATEGORIES]

export const TITLE_MIN = 5
export const TITLE_MAX = 200
export const CONTENT_MIN = 10
export const CONTENT_MAX = 20000

// Returns an error message for the member, or null when the post can be sent.
export function validatePost({ title = '', content = '', category = 'Story' } = {}) {
  const t = String(title).trim()
  const c = String(content).trim()
  if (t.length < TITLE_MIN) return `Give your post a title of at least ${TITLE_MIN} characters.`
  if (t.length > TITLE_MAX) return `Keep the title under ${TITLE_MAX} characters.`
  if (c.length < CONTENT_MIN) return `Write at least ${CONTENT_MIN} characters.`
  if (c.length > CONTENT_MAX) return `Keep your post under ${CONTENT_MAX} characters.`
  if (!POST_CATEGORIES.includes(category)) return 'Pick a topic for your post.'
  return null
}

export function filterPosts(posts, category) {
  const list = Array.isArray(posts) ? posts : []
  if (!category || category === 'All') return list
  return list.filter((p) => (p.category || 'Story') === category)
}

// The like count to show, given the server's count and what the member did
// on this device. The server does not say whether the member already liked a
// post, so a post is only counted as liked here after a tap.
export function likeCountOf(post, likedHere) {
  const base = Number(post?.likes) || 0
  return likedHere ? base + 1 : base
}

export function toggleSetMember(set, key) {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}
