// Scam warning for the web app's messages, the same check the phone app
// uses (mobile/src/safety.js). It runs in the browser only and never blocks
// a message.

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
