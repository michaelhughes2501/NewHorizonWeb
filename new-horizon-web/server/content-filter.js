// A basic filter for what members post (Apple's guideline 1.2 asks apps with
// user content to filter objectionable material before it is posted).
// BLOCKED_TERMS is a comma-separated list kept in the server settings, so the
// words themselves don't live in the code. Matching ignores case and works on
// whole words. Reports and blocking cover what a word list can't catch.
export function createContentFilter(env = process.env) {
  const terms = String(env.BLOCKED_TERMS || '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  const patterns = terms.map((t) => new RegExp(`(^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu'))
  return function isAllowed(...texts) {
    return !texts.some((text) => typeof text === 'string' && patterns.some((re) => re.test(text)))
  }
}
