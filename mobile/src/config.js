// Where the phone app finds New Horizon. Expo inlines EXPO_PUBLIC_* values at
// build time (set them in eas.json or a local .env). None of them are secrets.
const strip = (v) => String(v || '').trim().replace(/\/+$/, '')

export const WEB_URL = strip(process.env.EXPO_PUBLIC_WEB_URL)
// The Express API from new-horizon-web. Defaults to <web url>/api.
export const API_URL = strip(process.env.EXPO_PUBLIC_API_URL) || (WEB_URL ? `${WEB_URL}/api` : '')
// Neon Auth base URL for the New_Horizons branch (same value as VITE_NEON_AUTH_URL).
export const AUTH_URL = strip(process.env.EXPO_PUBLIC_NEON_AUTH_URL)

export const BACKEND_READY = Boolean(API_URL && AUTH_URL)
export const PRIVACY_URL = WEB_URL ? `${WEB_URL}/privacy` : ''
export const TERMS_URL = WEB_URL ? `${WEB_URL}/terms` : ''
export const DELETE_INFO_URL = WEB_URL ? `${WEB_URL}/delete-account` : ''
