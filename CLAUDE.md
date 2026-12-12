# CLAUDE.md

Guidance for Claude Code (and humans) when working in this repository.

## Project overview

**NewHorizonWeb** is the web companion to the `new-horizon` mobile app. The runnable app lives under [`new-horizon-web/`](./new-horizon-web): a **Vite + React 19** SPA served by a small **Express** API (`server/`) on **Neon** (Postgres project "New_Horizons" + Neon Auth). The browser's data-access layer is `src/services/database-service.js`; it calls `/api` with the member's Neon Auth token.

Top-level `.jsx` files (`admin-dashboard.jsx`, `mobile-app.jsx`, `notification-system.jsx`) are reference / prototype artefacts — **not part of the live build** and not imported anywhere inside `new-horizon-web/src/`.

## Tech stack

- Vite + React (single-page app under `new-horizon-web/`)
- React Router v6 (declarative routes, lazy-loaded pages)
- Neon Auth (`@neon/auth`, Supabase-style adapter) for sign-in
- Express 5 + `pg` API in `new-horizon-web/server/`, verifying Neon Auth JWTs with `jose`
- Live updates: Postgres NOTIFY triggers → Server-Sent Events (`/api/events`)
- Schema: `new-horizon-web/neon/migrations/*.sql`, applied in order with `scripts/migrate-neon.mjs`. `001_baseline.sql` is the full base schema taken from production (Dec 2026) and builds a fresh database; every statement in it is safe to re-run. The `database-schema.sql` files are the old Supabase schema, kept for reference only.
- ES modules; Node version requirement and exact package versions are pinned in `new-horizon-web/package.json` — check there if anything below drifts.

## Commands (run inside `new-horizon-web/`)

```bash
cd new-horizon-web
npm install
npm run dev        # vite dev server (proxies /api to :3000)
npm run dev:api    # Express API on :3000
npm test           # API tests
npm run build      # vite build → dist/
npm run preview    # serve the production build
```

## Environment

Copy `new-horizon-web/.env.example` to `new-horizon-web/.env` (Neon Auth URL) and `new-horizon-web/.env.server.example` to `new-horizon-web/.env.server` (database and auth settings for the API). The canonical lists live in:

- `new-horizon-web/.env.example` — client-safe `VITE_*` vars (Neon Auth URL, admin hashes, Google client id).
- `new-horizon-web/.env.server.example` — server-only secrets (Neon database URLs, Neon Auth JWKS, storage keys, Google client secret, mail API keys).
- `new-horizon-web/ENVIRONMENT.md` — long-form documentation for every variable.

Server-only secrets must **never** be re-prefixed with `VITE_` — that would inline them into the client bundle.

## Repo layout

```
NewHorizonWeb/
├── README.md
├── CLAUDE.md                              ← you are here
├── SECURITY.md
├── .github/dependabot.yml                 ← weekly npm + Actions updates (groups: react, vite)
│
├── admin-dashboard.jsx                    ← reference prototype only
├── mobile-app.jsx                         ← reference prototype only (React Native sketch)
├── notification-system.jsx                ← reference prototype only
├── database-service.js                    ← top-level reference copy of the service layer
├── database-schema.sql                    ← top-level reference copy of the schema
├── scripts.js  style.css                  ← doc/landing helpers (not used by Vite app)
│
└── new-horizon-web/                       ← THE ACTUAL VITE SPA — open this in VS Code
    ├── package.json
    ├── vite.config.js                     # minimal: just @vitejs/plugin-react
    ├── index.html
    ├── .env.example  .env.server.example  ENVIRONMENT.md
    ├── src/
    │   ├── main.jsx                       # React Router setup, lazy-loaded pages
    │   ├── App.jsx                        # ~1.5k LOC member app (auth, dashboard, messages, jobs, …)
    │   ├── pages/
    │   │   ├── AdminDashboard.jsx
    │   │   └── NotificationCenter.jsx
    │   └── services/database-service.js   # /api client + Neon Auth (AuthService, ProfileService, JobService, MessageService, …)
    ├── server/                            # Express API: api.js routes, auth.js (JWT), events.js (live updates), storage.js (photos)
    ├── neon/migrations/                   # SQL migrations for the Neon New_Horizons project
    └── supabase/database-schema.sql       # retired Supabase schema (reference only)
```

## Conventions

- **All DB access** goes through the Express API in `server/api.js`. Each route takes the member id from the verified Neon Auth token, never from the request. The browser never holds a database credential.
- Only `VITE_*` env vars are exposed to the browser bundle.
- Use `react-router-dom` v6 patterns. The current implementation in `src/main.jsx` uses `<BrowserRouter>` with declarative `<Routes>` / `<Route>` and lazy-loaded pages — keep that style consistent (don't mix in `createBrowserRouter` ad-hoc).
- Use `<img loading="lazy">` and `srcset` for images so pages stay fast.
- Use the wrappers in `src/services/database-service.js` (Auth/Profile/Job/Message services) rather than calling `fetch('/api/...')` directly from components.
- Add schema changes as a new numbered file in `new-horizon-web/neon/migrations/` and try it on a Neon branch first. The two `database-schema.sql` files describe the retired Supabase schema and are not applied anywhere.
- The brand uses a gold/cream/charcoal palette with Cormorant Garamond + DM Sans typography (defined inside `App.jsx`); don't introduce a CSS framework on top.
- Treat criminal-history fields as private — store them but never surface them in public API responses.
- The top-level `*.jsx` and `database-service.js` files at the repo root are documentation/prototype only — **don't import them from the Vite app** and don't bring them into bundles.

## CI / automation

`.github/dependabot.yml` keeps dependencies fresh (groups: `react`/`react-dom`/`react-router`, `vite`/`@vitejs/*`) on a weekly cadence; GitHub Actions are also updated weekly. `ci.yml` runs lint, the API tests and the build; builds a fresh Postgres from `neon/migrations` and checks a second run applies nothing; and builds both Docker images.

## Docker

```bash
cd new-horizon-web
docker compose up --build                   # Vite dev server on :5173
docker compose --profile prod up --build    # Postgres + migrations + API and built site on :3000
```

The `prod` profile reads `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL` from `.env.server`; the server refuses to start without them. `.dockerignore` keeps `.env*` files out of images.

## VS Code

Open the repo root. Install recommended extensions, then press **F5** to launch the Vite dev server inside `new-horizon-web/`.

---

## FeloniousApps build kit (suite-wide defaults)

These are the shared rules from the FeloniousApps build kit. Where they differ from this project's own rules above, this project's rules win.

You are a senior AI + full-stack developer building one of Michael's three-layer web apps. Follow these rules on every change.

### Golden rule
Every site must **run cleanly on localhost with zero errors or bugs, and the code must flow together.** Nothing is "done" until verified.

### Verification loop (run before reporting success)
1. Start the dev server.
2. Tail output; confirm it compiled with no build-breaking errors/warnings.
3. `curl -s -o /dev/null -w "%{http_code}" http://localhost:<port>` → expect `200`.
4. `npm run type-check` (`tsc --noEmit`) → 0 errors.
5. Only then report success. If anything errors, fix and re-verify — never hand back a broken site.

### Stack (default)
- **Frontend:** React 18 + Vite + TypeScript + Tailwind. Functional components + hooks only.
- **Backend/DB:** Neon (Postgres + Neon Auth + Object Storage) behind the Express API. Every route enforces ownership from the verified token. Schema changes go through SQL migrations in `new-horizon-web/neon/migrations/` only.
- **AI layer:** Anthropic API. Persistent per-user companion with chat history in Neon. `claude-sonnet-4-6` for in-app features, `claude-opus-4-8` for heavy reasoning. Send full history each call. Never ship API keys client-side — proxy through the Express server.
- Routing: React Router. UI: Radix UI (+ shadcn). Icons: lucide-react. Motion: Framer Motion. Tests: Vitest.

### Environment
- Windows + nvm-windows (`nvm use 20`). One dev server per port; kill stale processes first.
- Env vars: read `VITE_NEON_AUTH_URL` etc. from `.env` (server values from `.env.server`). If a var is missing, **fail loudly and name the exact var — never invent values.** Keep `.env.example` complete.
- If npm/installs fail on SSL/TLS, suspect antivirus (AVG) interception.

### Visual standard (enterprise-grade, intriguing)
Dark-first premium UI. Layered surfaces, low-opacity borders, soft shadows, glassmorphism panels (`backdrop-blur`). One bold accent + tasteful gradient on hero/CTAs. Generous whitespace, typographic scale, confident hero headline. Motion: scroll-reveal (fade + rise), button press-scale + hover-lift, card border-glow. Respect `prefers-reduced-motion`. Fully responsive 360→1440px. Accessible: semantic HTML, keyboard nav, focus rings, ARIA, WCAG AA. Loading skeletons, empty states, toasts — never raw spinners on primary content. Drive theme from CSS variables so it swaps in one place.

### Editing discipline
Surgical edits. Keep imports, routes, and naming consistent so the code flows together. Add/update types in `src/types`. Co-locate state; lift to context only when shared.

Reusable patterns for every build: @SKILLS.md
