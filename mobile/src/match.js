// Simple, explainable "what you have in common" for the Connect tab.
// Works only on what the community list already returns (interests and the
// state a member chose to show); nothing private is used.
const norm = (s) => String(s || '').trim().toLowerCase()

export function sharedInterests(mine = [], theirs = []) {
  const wanted = new Set((theirs || []).map(norm).filter(Boolean))
  const seen = new Set()
  const out = []
  for (const interest of mine || []) {
    const key = norm(interest)
    if (key && wanted.has(key) && !seen.has(key)) {
      seen.add(key)
      out.push(String(interest).trim())
    }
  }
  return out
}

// 0 to 100: 15 points for each shared interest, 10 for the same state.
export function compatibility(me, member) {
  const shared = sharedInterests(me?.interests, member?.interests)
  let score = shared.length * 15
  if (me?.state && member?.state && norm(me.state) === norm(member.state)) score += 10
  return { score: Math.min(score, 100), shared }
}

// A short line for a member card, or '' when there is nothing in common.
export function commonGroundText(me, member) {
  const { shared } = compatibility(me, member)
  if (!shared.length) return ''
  if (shared.length === 1) return `You both like ${shared[0]}`
  if (shared.length === 2) return `You both like ${shared[0]} and ${shared[1]}`
  return `You share ${shared.length} interests, like ${shared[0]} and ${shared[1]}`
}
