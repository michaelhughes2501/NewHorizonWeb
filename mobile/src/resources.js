// Reentry resources and the "Find help" guide for the phone app.
// This guide works offline and calls no AI service: it matches a question to
// a topic and points to the right resources and app tabs. If New Horizon
// later adds an assistant endpoint to the server, the app can call it
// through src/api.js; no AI key ever belongs in the app.

export const RESOURCE_CATEGORIES = [
  {
    key: 'housing',
    title: 'Housing',
    emoji: '🏠',
    tip: 'Ask about transitional housing and second-chance landlords. Your parole or probation officer may also know local programs.',
    resources: [
      { name: 'Reentry Housing Network', description: 'Find transitional housing and reentry-friendly landlords.', url: 'https://www.reentrycouncil.org/housing' },
      { name: 'HUD Reentry Resources', description: 'Federal housing assistance programs for people leaving incarceration.', url: 'https://www.hud.gov/program_offices/public_indian_housing/programs/ph/reentry' },
    ],
  },
  {
    key: 'jobs',
    title: 'Jobs & Employment',
    emoji: '💼',
    tip: 'Fair-chance employers are listed first in the Jobs tab. Save the ones you like and apply from your phone.',
    tab: 'Jobs',
    resources: [
      { name: 'National HIRE Network', description: 'Job training and placement for people with criminal records.', url: 'https://www.hirenetwork.org' },
      { name: 'Honest Jobs', description: 'Job board specifically for people with records.', url: 'https://www.honestjobs.com' },
    ],
  },
  {
    key: 'legal',
    title: 'Legal Aid',
    emoji: '⚖️',
    tip: 'Rules for sealing records and restoring rights differ by state. Free legal aid can tell you what applies to you.',
    resources: [
      { name: 'Legal Services Corporation', description: 'Free civil legal aid for low-income Americans.', url: 'https://www.lsc.gov/about-lsc/find-legal-aid' },
      { name: 'Restoration of Rights Project', description: 'State-by-state guide to restoring rights after conviction.', url: 'https://ccresourcecenter.org/state-restoration-profiles' },
    ],
  },
  {
    key: 'mental_health',
    title: 'Mental Health',
    emoji: '🧠',
    tip: 'You don’t have to carry it alone. These lines are free and open around the clock.',
    resources: [
      { name: '988 Suicide & Crisis Lifeline', description: 'Call or text 988, any time, for free and confidential support.', url: 'https://988lifeline.org' },
      { name: 'SAMHSA Helpline', description: '24/7 free, confidential treatment referral service.', url: 'https://www.samhsa.gov/find-help/national-helpline' },
      { name: 'Crisis Text Line', description: 'Text HOME to 741741 for free 24/7 crisis support.', url: 'https://www.crisistextline.org' },
    ],
  },
  {
    key: 'community',
    title: 'Community & Connections',
    emoji: '🤝',
    tip: 'Share your story or read others’ in the Community tab, or meet members near you in Connect.',
    tab: 'Community',
    resources: [],
  },
]

const TOPIC_RULES = [
  ['mental_health', /\b(depress|anxi|suicid|crisis|lonely|stress|mental|therap|counsel|panic|hopeless|sad)/],
  ['jobs', /\b(job|work|employ|hire|hiring|career|resume|interview|wage|paycheck)/],
  ['housing', /\b(hous|rent|landlord|shelter|apartment|lease|place to (live|stay)|homeless)/],
  ['legal', /\b(legal|lawyer|attorney|expunge|seal|record|rights|court|parole|probation|vote)/],
  ['community', /\b(connect|match|meet|date|dating|friend|communit|peer|mentor|story|support group)/],
]

// Maps a free-text question to one of the RESOURCE_CATEGORIES keys, or 'general'.
export function detectTopic(query) {
  const q = String(query || '').toLowerCase()
  for (const [topic, re] of TOPIC_RULES) if (re.test(q)) return topic
  return 'general'
}

export function categoryFor(topic) {
  return RESOURCE_CATEGORIES.find((c) => c.key === topic) || null
}

// Only https links are opened from this list.
export function isSafeResourceUrl(url) {
  return /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(String(url || ''))
}
