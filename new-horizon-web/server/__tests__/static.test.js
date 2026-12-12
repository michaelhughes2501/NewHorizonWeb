import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startApp } from './helpers.js'

let dist
before(() => {
  dist = mkdtempSync(join(tmpdir(), 'nh-dist-'))
  mkdirSync(join(dist, 'assets'))
  writeFileSync(join(dist, 'index.html'), '<!doctype html><div id="root"></div>')
  writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(1)')
  writeFileSync(join(dist, 'manifest.json'), '{}')
})
after(() => rmSync(dist, { recursive: true, force: true }))

test('app routes get the app shell, never cached', async () => {
  const app = await startApp({ distDir: dist })
  const root = await app.call('/', { token: null })
  const deep = await app.call('/admin', { token: null })
  await app.close()
  assert.equal(root.status, 200)
  assert.match(root.body, /id="root"/)
  assert.equal(root.headers.get('cache-control'), 'no-cache')
  assert.equal(deep.status, 200)
  assert.match(deep.body, /id="root"/)
  assert.equal(deep.headers.get('cache-control'), 'no-cache')
})

test('a direct request for index.html is not cached either', async () => {
  const app = await startApp({ distDir: dist })
  const r = await app.call('/index.html', { token: null })
  await app.close()
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('cache-control'), 'no-cache')
})

test('fingerprinted assets are cached for a year', async () => {
  const app = await startApp({ distDir: dist })
  const r = await app.call('/assets/index-abc123.js', { token: null })
  await app.close()
  assert.equal(r.status, 200)
  assert.match(r.headers.get('cache-control'), /max-age=31536000/)
  assert.match(r.headers.get('cache-control'), /immutable/)
})

test('missing files are 404s, not the app shell served as a script', async () => {
  const app = await startApp({ distDir: dist })
  const asset = await app.call('/assets/gone-999.js', { token: null })
  const file = await app.call('/robots.txt', { token: null })
  const vercel = await app.call('/_vercel/insights/script.js', { token: null })
  await app.close()
  assert.equal(asset.status, 404)
  assert.equal(file.status, 404)
  assert.equal(vercel.status, 404)
})
