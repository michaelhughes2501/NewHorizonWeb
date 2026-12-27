// Env-name resolution. Plain names are canonical; the NHWEB_* prefixed names
// a Vercel-Neon integration injects (preview has only those today) are
// accepted as fallbacks so a prefixed integration never leaves the app blind
// to its own database or auth. Errors name the accepted variables only,
// never values.
export const POOLED_URL_NAMES = ['DATABASE_URL', 'NHWEB_DATABASE_URL']
export const DIRECT_URL_NAMES = ['DIRECT_URL', 'DATABASE_URL_UNPOOLED', 'NHWEB_DATABASE_URL_UNPOOLED']
export const AUTH_BASE_NAMES = ['NEON_AUTH_BASE_URL', 'NHWEB_NEON_AUTH_BASE_URL']
export const AUTH_JWKS_NAMES = ['NEON_AUTH_JWKS_URL', 'NHWEB_NEON_AUTH_JWKS_URL']

const firstSet = (env, names) => {
  for (const name of names) {
    const value = env[name]?.trim()
    if (value) return value
  }
  return undefined
}

/** Pooled connection string for runtime queries. */
export const resolveDatabaseUrl = (env = process.env) => firstSet(env, POOLED_URL_NAMES)

/** Unpooled/direct connection string for migrations and the LISTEN
 *  connection. Falls back to the pooled string only when no direct name
 *  is set. */
export const resolveDirectUrl = (env = process.env) =>
  firstSet(env, DIRECT_URL_NAMES) ?? resolveDatabaseUrl(env)

export const resolveAuthBaseUrl = (env = process.env) => firstSet(env, AUTH_BASE_NAMES)

/** JWKS URL: explicit name if set, else derived from the auth base URL
 *  (Neon Auth serves it at <base>/.well-known/jwks.json). The prefixed
 *  integration injects no JWKS name, so derivation is what makes preview
 *  auth work at all. */
export function resolveAuthJwksUrl(env = process.env) {
  const explicit = firstSet(env, AUTH_JWKS_NAMES)
  if (explicit) return explicit
  const base = resolveAuthBaseUrl(env)
  return base ? `${base.replace(/\/+$/, '')}/.well-known/jwks.json` : undefined
}

/** Names-only problem report for required settings, or null when usable. */
export function settingsProblem(env = process.env) {
  const missing = []
  if (!resolveDatabaseUrl(env)) missing.push(POOLED_URL_NAMES.join(' or '))
  if (!resolveAuthBaseUrl(env)) missing.push(AUTH_BASE_NAMES.join(' or '))
  if (missing.length) return `Server is missing settings: ${missing.join(', ')}`
  const invalid = []
  for (const [names, value] of [
    [AUTH_BASE_NAMES, resolveAuthBaseUrl(env)],
    [AUTH_JWKS_NAMES, resolveAuthJwksUrl(env)],
  ]) {
    try {
      new URL(value)
    } catch {
      invalid.push(names.join(' or '))
    }
  }
  if (invalid.length) return `Server has invalid settings: ${invalid.join(', ')}`
  return null
}
