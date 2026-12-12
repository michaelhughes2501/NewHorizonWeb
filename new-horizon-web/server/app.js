import { join } from 'node:path'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { createApiRouter } from './api.js'

// Builds the web server: the JSON API under /api and, when distDir is given,
// the built React app with a single-page-app fallback.
export function createApp({ db, verifyToken, hub, storage, distDir, fetchImpl, env = process.env } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', Number(env.TRUST_PROXY ?? 1))

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    })
    next()
  })

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: Number(env.API_RATE_LIMIT) || 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: (req) => req.path === '/events',
    }),
    createApiRouter({ db, verifyToken, hub, storage, fetchImpl, env }),
  )

  if (distDir) {
    // Vite fingerprints everything in /assets, so those files never change
    // under the same name and can be cached for a year.
    app.use(
      '/assets',
      express.static(join(distDir, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }),
    )
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        // The app shell names the current asset files, so it must never be
        // served stale, even when requested directly as /index.html.
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache')
        },
      }),
    )
    // Vercel-only scripts (Web Analytics) do not exist on other hosts. Answer
    // 404 rather than index.html, which the browser would run as a script.
    app.all('/_vercel/{*splat}', (_req, res) => res.status(404).end())
    // Express 5 (path-to-regexp v8) needs a named wildcard; a bare "*" throws.
    app.get('/{*splat}', (req, res) => {
      // A missing file (has an extension) is a 404, not the app shell.
      if (/\.[a-z0-9]+$/i.test(req.path)) return res.status(404).end()
      res.set('Cache-Control', 'no-cache')
      res.sendFile('index.html', { root: distDir })
    })
  }
  return app
}
