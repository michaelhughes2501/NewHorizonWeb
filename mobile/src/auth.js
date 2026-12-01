// Sign-in for the phone app, against Neon Auth (Managed Better Auth).
//
// Neon Auth keeps the session in an HTTP-only cookie. React Native's fetch
// stores and sends cookies through the phone's own cookie store (NSURLSession
// on iOS, OkHttp on Android), so the session survives app restarts without
// the app ever handling it. The API needs a short-lived JWT instead; we ask
// Neon Auth for one and refresh it a minute before it expires.
//
// Neon Auth only accepts requests from trusted origins. Native apps have no
// origin, so we send https://localhost, which Neon Auth trusts by default
// (the same approach as Neon's Capacitor plugin).
const ORIGIN = 'https://localhost'
const REFRESH_EARLY_MS = 60_000

export class AuthError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function base64UrlDecode(part) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const s = part.replace(/-/g, '+').replace(/_/g, '/')
  let out = ''
  let buffer = 0
  let bits = 0
  for (const ch of s) {
    const v = chars.indexOf(ch)
    if (v < 0) continue
    buffer = (buffer << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out += String.fromCharCode((buffer >> bits) & 0xff)
    }
  }
  // Non-ASCII names stay as raw bytes; only the numeric exp claim is read.
  return out
}

export function jwtExpiry(jwt) {
  try {
    const payload = JSON.parse(base64UrlDecode(jwt.split('.')[1]))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0
  } catch {
    return 0
  }
}

export function createAuth({ authUrl, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
  let jwt = null
  let jwtExp = 0
  let pending = null

  const call = async (path, { method = 'GET', body } = {}) => {
    const headers = { Origin: ORIGIN, Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetchImpl(`${authUrl}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const data = await res.json().catch(() => null)
    return { res, data }
  }

  const fail = (res, data, fallback) => {
    throw new AuthError(res.status, data?.message || data?.error?.message || fallback)
  }

  // Asks Neon Auth for a fresh JWT for the current session (null when signed out).
  const fetchJwt = async () => {
    const tokenRes = await call('/token')
    if (tokenRes.res.ok && typeof tokenRes.data?.token === 'string') return tokenRes.data.token
    const sessionRes = await call('/get-session')
    const header = sessionRes.res.headers?.get?.('set-auth-jwt')
    if (sessionRes.res.ok && sessionRes.data && header) return header
    return null
  }

  const remember = (token) => {
    jwt = token
    jwtExp = token ? jwtExpiry(token) : 0
    return token
  }

  return {
    async signIn(email, password) {
      const { res, data } = await call('/sign-in/email', { method: 'POST', body: { email: email.trim(), password } })
      if (!res.ok) fail(res, data, 'Those details did not match an account.')
      remember(await fetchJwt())
      if (!jwt) throw new AuthError(401, 'Signed in, but the session could not be started. Please try again.')
      return data?.user || null
    },

    async signUp({ name, email, password }) {
      const { res, data } = await call('/sign-up/email', { method: 'POST', body: { name: name.trim(), email: email.trim(), password } })
      if (!res.ok) fail(res, data, 'The account could not be created.')
      remember(await fetchJwt())
      // With email verification switched on, there is no session until the code is entered.
      return { user: data?.user || null, signedIn: Boolean(jwt) }
    },

    async signOut() {
      try {
        await call('/sign-out', { method: 'POST', body: {} })
      } finally {
        remember(null)
      }
    },

    // A valid JWT for the API, refreshed shortly before it expires, or null.
    async getToken() {
      if (jwt && jwtExp - REFRESH_EARLY_MS > now()) return jwt
      if (!pending) {
        pending = fetchJwt()
          .then(remember)
          .catch(() => remember(null))
          .finally(() => {
            pending = null
          })
      }
      return pending
    },

    forget() {
      remember(null)
    },
  }
}
