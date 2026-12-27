import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveDatabaseUrl,
  resolveDirectUrl,
  resolveAuthBaseUrl,
  resolveAuthJwksUrl,
  settingsProblem,
} from '../env.js'

test('pooled URL accepts DATABASE_URL or NHWEB_DATABASE_URL, plain first', () => {
  assert.equal(resolveDatabaseUrl({ DATABASE_URL: 'postgres://plain', NHWEB_DATABASE_URL: 'postgres://prefixed' }), 'postgres://plain')
  assert.equal(resolveDatabaseUrl({ NHWEB_DATABASE_URL: 'postgres://prefixed' }), 'postgres://prefixed')
  assert.equal(resolveDatabaseUrl({ DATABASE_URL: '  ' }), undefined)
})

test('direct URL prefers DIRECT_URL, then unpooled names, then pooled', () => {
  const env = {
    DATABASE_URL: 'postgres://pooled',
    NHWEB_DATABASE_URL_UNPOOLED: 'postgres://nhweb-direct',
    DATABASE_URL_UNPOOLED: 'postgres://unpooled',
    DIRECT_URL: 'postgres://direct',
  }
  assert.equal(resolveDirectUrl(env), 'postgres://direct')
  assert.equal(resolveDirectUrl({ ...env, DIRECT_URL: '' }), 'postgres://unpooled')
  assert.equal(resolveDirectUrl({ NHWEB_DATABASE_URL: 'postgres://prefixed', NHWEB_DATABASE_URL_UNPOOLED: 'postgres://nhweb-direct' }), 'postgres://nhweb-direct')
  assert.equal(resolveDirectUrl({ NHWEB_DATABASE_URL: 'postgres://prefixed' }), 'postgres://prefixed')
  assert.equal(resolveDirectUrl({}), undefined)
})

test('prefixed-only preview settings are usable, JWKS derived from auth base', () => {
  const env = {
    NHWEB_DATABASE_URL: 'postgres://prefixed',
    NHWEB_NEON_AUTH_BASE_URL: 'https://auth.example.test/neondb/auth',
  }
  assert.equal(resolveAuthBaseUrl(env), 'https://auth.example.test/neondb/auth')
  assert.equal(resolveAuthJwksUrl(env), 'https://auth.example.test/neondb/auth/.well-known/jwks.json')
  assert.equal(settingsProblem(env), null)
})

test('explicit JWKS name wins over derivation', () => {
  const env = { NEON_AUTH_BASE_URL: 'https://a.test/auth/', NEON_AUTH_JWKS_URL: 'https://a.test/jwks' }
  assert.equal(resolveAuthJwksUrl(env), 'https://a.test/jwks')
})

test('missing settings report names only, plain and prefixed', () => {
  assert.match(settingsProblem({}), /DATABASE_URL or NHWEB_DATABASE_URL/)
  assert.match(settingsProblem({}), /NEON_AUTH_BASE_URL or NHWEB_NEON_AUTH_BASE_URL/)
  assert.match(
    settingsProblem({ DATABASE_URL: 'postgres://x', NEON_AUTH_BASE_URL: 'not a url' }),
    /invalid settings: NEON_AUTH_BASE_URL or NHWEB_NEON_AUTH_BASE_URL/,
  )
})
