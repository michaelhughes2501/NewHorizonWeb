// Message safety helpers for the phone app. These run on the phone only; the
// server still checks every message (length and the community word filter).

export const MESSAGE_MAX = 2000 // same limit as POST /api/messages

// Patterns that often show up in romance and money scams. A match never
// blocks anything; the app shows a gentle warning beside the message.
const SCAM_PATTERNS = [
  /\b(whats\s?app|telegram|signal|kik|snap(chat)?)\s+(me|only)\b/i,
  /\b(text|add|message|reach)\s+me\s+on\s+(whats\s?app|telegram|signal|kik|snap(chat)?)\b/i,
  /\bsend\s+(me\s+)?(money|cash|funds|a\s+gift\s*card|gift\s*cards?|crypto|bitcoin|btc|eth|usdt)\b/i,
  /\b(cash\s?app|venmo|zelle|paypal|western\s+union|money\s*gram)\s+me\b/i,
  /\b(gift\s*card|itunes\s+card|steam\s+card)s?\b.*\b(code|number|pin)s?\b/i,
  /\bclick\s+(here|this\s+link|the\s+link)\b/i,
  /\b(verif(y|ication)|processing|release|customs)\s+fee\b/i,
  /\binvest(ment)?\s+(opportunity|platform)\b.*\b(guaranteed|profit|returns?)\b/i,
  /\b(bank|account|routing)\s+(number|details|info)\b/i,
]

export function detectScam(text) {
  const t = String(text || '')
  if (!t.trim()) return { flagged: false }
  for (const pattern of SCAM_PATTERNS) {
    if (pattern.test(t)) {
      return {
        flagged: true,
        reason: 'This looks like a common scam. Never send money, gift cards or account details to someone you met online.',
      }
    }
  }
  return { flagged: false }
}

// Returns an error message, or null when the message can be sent.
export function validateOutgoingMessage(text) {
  const t = String(text || '').trim()
  if (!t) return 'Write a message first.'
  if (t.length > MESSAGE_MAX) return `Keep messages under ${MESSAGE_MAX} characters.`
  return null
}

export const CONVERSATION_STARTERS = [
  "What's a goal you're working toward this year?",
  "What's your favorite way to spend a free weekend?",
  'What inspired you to join New Horizon?',
  "What's one accomplishment you're most proud of?",
  'If you could learn any new skill, what would it be?',
]

// A few starters to offer in an empty conversation. `random` is injectable
// so tests get a stable answer.
export function pickStarters(count = 3, random = Math.random) {
  const pool = [...CONVERSATION_STARTERS]
  const out = []
  while (out.length < count && pool.length) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0])
  }
  return out
}
