# AGENTS.md

Guidance for Codex (and humans) when working in this repository. `CLAUDE.md` holds the same rules in more detail; if the two disagree, `new-horizon-web/package.json` and `CLAUDE.md` win.

## Project overview

**NewHorizonWeb** is the web companion to the `new-horizon` mobile app. The runnable app lives under [`new-horizon-web/`](./new-horizon-web): a **Vite + React 19** single-page app served by a small **Express 5** API (`new-horizon-web/server/`) on **Neon** (Postgres project "New_Horizons" + Neon Auth). The browser's data layer is `new-horizon-web/src/services/database-service.js`; it calls `/api` with the member's Neon Auth token.

Top-level `.jsx` files (`admin-dashboard.jsx`, `mobile-app.jsx`, `notification-system.jsx`) are reference prototypes only, not part of the live build.

## Tech stack

- Vite + React 19, React Router (`<BrowserRouter>` with declarative `<Routes>` and lazy-loaded pages)
- Neon Auth (`@neon/auth`) for sign-in
- Express 5 + `pg` API in `new-horizon-web/server/`, verifying Neon Auth JWTs with `jose`
- Live updates: Postgres NOTIFY triggers → Server-Sent Events (`/api/events`)
- Schema changes: numbered SQL files in `new-horizon-web/neon/migrations/`, applied with `npm run migrate`
- Exact versions and the Node requirement are in `new-horizon-web/package.json`

## Commands (run inside `new-horizon-web/`)

There is no root `package.json` or root lockfile and no npm workspace: the canonical lockfiles are `new-horizon-web/package-lock.json` (web, used by CI/Docker/Dependabot) and `mobile/package-lock.json`. Do not run `npm install` at the repo root; it only creates an empty stub lockfile, which `.gitignore` now blocks.

```bash
cd new-horizon-web
npm install
npm run dev        # Vite dev server (proxies /api to :3000)
npm run dev:api    # Express API on :3000
npm test           # API tests
npm run lint
npm run build      # vite build → dist/
npm start          # serve dist/ and /api from one Express process
```

## Environment

- `new-horizon-web/.env.example` → `.env`: browser-safe `VITE_*` settings (Neon Auth URL, admin email hashes, Google client id, optional `VITE_DEMO_MODE`).
- `new-horizon-web/.env.server.example` → `.env.server`: server-only secrets (Neon database URLs, Neon Auth JWKS, storage and mail keys).
- `new-horizon-web/ENVIRONMENT.md` documents every variable.

Server-only secrets must never get a `VITE_` prefix: that inlines them into the browser bundle.

## Demo mode

Sample data (`src/data/mockData.js`) and the demo login load only when Neon Auth is not configured **and** the build is `npm run dev` or has `VITE_DEMO_MODE=true`. A production build without Neon Auth settings shows a "not set up yet" screen. Live members never see sample people, jobs, posts or counts, even when a request fails.

## Conventions

- All database access goes through the Express API in `server/api.js`. Each route takes the member id from the verified token, never from the request body. The browser never holds a database credential.
- Use the service wrappers in `src/services/database-service.js` rather than calling `fetch('/api/...')` from components.
- Treat criminal-history fields as private: store them, never return them in public API responses.
- Brand: gold/cream/charcoal palette with Cormorant Garamond + DM Sans (tokens in `src/App.jsx`). Use `T.goldDeep` for gold text, buttons and focus rings on light backgrounds; `T.gold`/`T.goldL` are for decoration and dark panels.
- Use `<img loading="lazy">` and `srcset` for images.
- The `database-schema.sql` files describe the retired Supabase schema and are not applied anywhere.

## VS Code

Open the repo root. Install the recommended extensions, then press **F5** to launch the Vite dev server inside `new-horizon-web/`.
