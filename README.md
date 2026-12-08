# Nexora

[![CI](https://github.com/vikramyadav1404/nexora/actions/workflows/ci.yml/badge.svg)](https://github.com/vikramyadav1404/nexora/actions/workflows/ci.yml)
[![Nightly encrypted backup](https://github.com/vikramyadav1404/nexora/actions/workflows/backup.yml/badge.svg)](https://github.com/vikramyadav1404/nexora/actions/workflows/backup.yml)
![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Postgres](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

 **Live:** [nexora.vikramyadav.me](https://nexora.vikramyadav.me)
 
A social feed and Q&A platform built around one constraint: your daily posting allowance is a function of your network size, not your subscription. An account with no connections can post nothing; ten or more connections unlocks unlimited. Consumption and participation precede broadcast, the inverse of how most feeds onboard. Everything else — Spaces, points, subscriptions — gives that constraint something to sit on.

![Nexora](docs/images/hero.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Implemented vs planned](#implemented-vs-planned)
- [API overview](#api-overview)
- [Scheduled jobs](#scheduled-jobs)
- [The security work](#the-security-work)
- [What's still open](#whats-still-open)
- [Project structure](#project-structure)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Deployment](#deployment)
- [Documentation](#documentation)
- [License](#license)

---

## Features

**Social**
- **Feed** with posts, comments, likes, shares and bookmarks; images and video attached straight to storage
- **Friends and follows** — friend requests (send, accept, decline, remove) and one-way follows; people suggestions
- **Onboarding by interest** — new accounts pick interests and follow interest hubs, so there is something to read before there is anything to post
- **Spaces** — topic hubs to browse and follow
- **Notifications** — live unread badge over Supabase Realtime, with mark-one and mark-all read
- **Search** across content, ranked in SQL and typo-tolerant
- **Profiles** with avatar and cover upload (cropped in the browser)

**Q&A**
- Ask questions, answer them, vote on both, and accept an answer
- Points and badges for contributing; a leaderboard; point transfers between users
- **Challenges** with progress toward each goal, and a check-in

**Network-size posting quota** (`server/db/helpers.js`)

| Connections (friends + follows) | Posts per day |
|---|---|
| 0 | 0 |
| 1 | 1 |
| 2 – 9 | 2 |
| 10 or more | Unlimited |

**Plans** (`server/routes/subscriptions.js`) — subscriptions change the daily *question* allowance, never the posting quota.

| Plan | Questions per day |
|---|---|
| Free | 1 |
| Bronze | 5 |
| Silver | 10 |
| Gold | Unlimited |

A short free trial of a paid plan is available, and Razorpay handles checkout (test mode).

**Account and safety**
- Email verification, forgot / change password, a password generator, and account deletion
- Two-factor sign-in (authenticator-app TOTP plus backup codes)
- Block users, report content; an admin console for reports, bans, the audit log and stats
- Optional AI assists: draft an answer, improve a question, suggest tags, summarise a thread, triage moderation
- Weekly digest email
- Interface language switch (English, Hindi, Spanish, Portuguese, Chinese, French), light and dark themes, installable as a PWA

## Screenshots

| Landing | Feed |
|---|---|
| ![Landing](docs/images/landing.png) | ![Feed](docs/images/feed-light.png) |
| **Q&A** | **Question** |
| ![Q&A](docs/images/qa.png) | ![Question](docs/images/question.png) |
| **Spaces** | **Leaderboard** |
| ![Spaces](docs/images/spaces.png) | ![Leaderboard](docs/images/leaderboard.png) |
| **Challenges** | **Mobile** |
| ![Challenges](docs/images/challenges.png) | ![Mobile](docs/images/mobile.png) |

---

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React 19 SPA"]
    S["Vercel Static<br/>Vite build"]
    A["Express API<br/>Vercel serverless, single handler"]
    PG[("Supabase Postgres")]
    ST["Supabase Storage<br/>private buckets"]
    CR["Vercel Cron"]
    RZ["Razorpay"]
    AN["Anthropic API"]

    B --> S
    B -->|"JWT header,<br/>refresh in httpOnly cookie"| A
    B -->|"media cookie,<br/>302 to signed URL"| A
    B -.->|"signed URL PUT"| ST
    A -->|PostgREST| PG
    A --> ST
    A -.optional.-> RZ
    A -.optional.-> AN
    RZ -.->|"HMAC webhook"| A
    CR --> A

    style B fill:#6E56F8,color:#fff,stroke:none
    style A fill:#6E56F8,color:#fff,stroke:none
    style PG fill:#3ECF8E,color:#000,stroke:none
```

In production the browser never calls the API host directly: `client/vercel.json` rewrites `/api/*` on the frontend's own origin to the API project, so the refresh cookie stays first-party (see `client/.env.production.example` for why `VITE_API_URL` must stay empty).

No Redis, no job queue, no worker. Scheduled work is authenticated HTTP endpoints hit by Vercel Cron; rate limiting is a Postgres table. The whole API is one serverless handler that mounts every router on first invocation and caches the app.

| Layer | Choice |
|---|---|
| Language | JavaScript. CommonJS server, ESM client. No TypeScript |
| Frontend | React 19, Vite 8, React Router 7, Motion 12, Axios |
| Styling | Hand-written CSS, custom properties, `data-theme` light/dark |
| Backend | Node, Express 4, helmet, express-rate-limit |
| Data access | `@supabase/supabase-js` against PostgREST. **No ORM** |
| Schema | Raw SQL, numbered migrations, recorded in a ledger table |
| Auth | `jsonwebtoken`, `bcryptjs`, TOTP against `node:crypto` |
| Tests | Vitest + Supertest (server), Vitest + Testing Library (client), Playwright end-to-end, SQL contract tests against a real Postgres in CI |

A REST API split into route modules, plus health, readiness and version probes. The API runs only against Supabase: there is no in-memory demo backend.

---

## Implemented vs planned

| | Status |
|---|---|
| Feed, posts, comments, likes, bookmarks | Implemented |
| Q&A: questions, answers, voting, accepted answers | Implemented |
| Network-size posting quota | Implemented — Postgres row lock |
| Points, badges, transfers | Implemented — transfer is a DB transaction, not app logic; votes and answer awards move points in the same transaction as their row |
| Two-factor auth (TOTP + backup codes) | Implemented — hand-rolled, all six RFC 6238 vectors tested |
| Email verification | Implemented, and now enforced on three actions |
| Subscriptions and checkout | Implemented — plans with a Razorpay plan id renew monthly on Razorpay Subscriptions (grace period on a failed renewal, access ends when retries run out, cancelling keeps the paid period); billing webhooks are applied exactly once and in order. Other plans use a one-time 30-day checkout |
| Search, ranked in SQL | Implemented — keyset-paged on `(rank, created_at, id)`; a query that is only a typo still matches, via word similarity |
| Media upload and serving | Implemented — direct-to-storage PUT, authorising redirect on read |
| AI assists | Implemented, optional — no-ops without `ANTHROPIC_API_KEY` |
| Weekly digest email | Implemented, optional — no-ops without SMTP |
| Realtime notifications | Implemented via Supabase Realtime |
| Migration ledger | Implemented — migration `019` records every applied file; production refuses to boot if a race-guard function is missing |
| Video transcoding | **Not built.** Video is stored and served untouched |
| `audit_logs` | Implemented — written by database triggers, so no code path can skip it; append-only; admin actions attributed to the admin |
| Cron dry-run and circuit breaker | Implemented — the manual sweep is dry by default, and any run that would delete more than 25% of what it scanned is refused |
| Frontend tests | Every route is mount-tested against fixtures, plus unit tests. Playwright drives login, the refresh-token cycle, logout and posting (including the direct-to-storage upload) in a real browser |
| Backups | Implemented — nightly in GitHub Actions, encrypted (AES-256-GCM) before upload |

---

## API overview

Every router is mounted in `server/index.js`. Unless marked otherwise, routes need an access token (`Authorization: Bearer …`).

| Base path | What it covers |
|---|---|
| `/api/auth` | Register, login, refresh, logout, current user; TOTP setup / enable / disable / verify and backup codes; email OTP and verification; forgot and change password; password generator; account deletion; Realtime token |
| `/api/posts` | Feed (keyset-paged), create, like, comment, share, delete |
| `/api/questions` | List, read, ask, vote, delete |
| `/api/answers` | Answer a question, vote, accept, delete |
| `/api/users` | Profiles, search, suggestions, interest catalog and onboarding, follow / unfollow, friend requests, avatar and cover, language change |
| `/api/spaces` | List Spaces and read one |
| `/api/challenges` | Challenges with progress toward each goal, and check-in |
| `/api/rewards` | Leaderboard, point transfers and transfer history |
| `/api/bookmarks` | List, add, remove |
| `/api/notifications` | List, mark one read, mark all read |
| `/api/search` | Ranked full-text search |
| `/api/subscriptions` | Plans, one-time orders, recurring subscriptions, payment verification, trial, cancel, billing history; Razorpay webhook (HMAC-signed, no session) |
| `/api/uploads` | Presigned direct-to-storage upload URLs |
| `/api/media/:bucket/*` | Authorising redirect to a short-lived signed URL (cookie, not header) |
| `/api/ai` | Optional AI assists (verified email required) |
| `/api/digests` | The signed-in user's weekly digest, built from their interests |
| `/api/blocks`, `/api/reports` | Block / unblock, list blocks, report content |
| `/api/admin` | Reports queue, ban / unban, audit log, stats, user search (admin only) |
| `/api/client-errors` | Browser error reports (no session, by design) |
| `/api/cron` | Scheduled jobs (`CRON_SECRET`, not a user session) |
| `/api/health`, `/api/ready`, `/api/version` | Health with per-table status, readiness probe, running build |

## Scheduled jobs

Vercel's Hobby plan allows two cron jobs, so maintenance is combined into one daily run (`server/vercel.json`).

| Schedule (UTC) | Endpoint | Does |
|---|---|---|
| Daily 03:00 | `/api/cron/daily` | Expires abandoned checkouts, clears old rate-limit rows, sweeps orphaned media (behind the 25% breaker), prunes old refresh tokens |
| Monday 09:00 | `/api/cron/weekly-digest` | Emails the weekly digest |
| Nightly 02:17 (GitHub Actions) | `.github/workflows/backup.yml` | Full encrypted backup, kept 14 days |

The individual jobs can also be run by hand: `POST /api/cron/sweep-transactions`, `/sweep-rate-limits`, and `/sweep-media` (dry unless confirmed). `/api/cron/keepalive` needs no secret, so a free uptime monitor can keep the database from pausing.

---

## The security work

Eight findings. What was wrong, why it mattered, what it is now.

The two that changed how the project works are written up in [docs/decisions/](docs/decisions/), and [what a month of audits found](docs/retrospective-2026-08.md) covers the pattern underneath all of them.

**The service-role key was reachable from the browser bundle.** That key bypasses row-level security entirely: it is the database, with no policy in front of it. Inlined into the client build, it hands every visitor full database control. Moved server-side, and made unrepeatable: `client/scripts/check-env.js` fails `npm run build` on any `VITE_`-prefixed variable holding a `service_role` JWT or a secret-shaped name. A convention nothing enforces gets broken on the next hurried deploy.

**JWT verification fell back to a hardcoded secret.** `jwtSecret()` returned `'dev_insecure_jwt'` when `JWT_SECRET` was unset. The value is in the source, so anyone who read the repo could mint a token for any user id — account takeover with no credentials, and indistinguishable from a real login in the logs. It was a development convenience, which is how such things reach production: it never fails, so nothing tells you the real secret is missing. Now it throws, and a boot assertion requires 32+ characters.

**CORS allowed any `*.vercel.app` origin with credentials.** Anyone can deploy to `attacker-anything.vercel.app`, which let an arbitrary site read authenticated responses for a logged-in visitor. Confirmed against production first: an unrelated `.vercel.app` origin came back echoed in `Access-Control-Allow-Origin`. Now an exact allowlist, localhost only outside production, plus an explicit escape hatch — so the next origin is added deliberately rather than by widening a pattern.

**The nightly cron would have deleted every attachment.** The worst of the eight, and it was live. Two faults. The kind map was `kind === 'avatar' ? 'avatar_key' : 'cover_key'` — correct for exactly as long as there were two kinds. A third, `post`, was added later; the ternary silently answered `cover_key`, so the sweep compared post objects against cover keys, matched nothing *by construction*, and judged every attachment an orphan. Separately, the query loading live keys discarded its error — one statement timeout returned an empty set, read as "nothing is referenced", deleting every avatar and cover. One shape twice: a failure to read data treated as data. The kind map is now explicit, so an unmapped kind makes the sweep **skip** that bucket, and the key load throws rather than returning a partial set. Skipping leaks orphans; guessing deletes live files; only one is recoverable. The sweep can now also run dry, and a breaker refuses any run shaped like either bug — one that wants to delete more than a quarter of what it scanned.

**Storage buckets were public.** Every avatar, cover and attachment was retrievable by anyone with the URL — no session, no authorisation — and keys are guessable enough to enumerate. Private posts were not private. Blast radius was established before the fix, not after: flipping a bucket private **invalidates every existing public URL**, so anything already shared stops working. Reads now go through `GET /api/media/:bucket/*`, which authorises the viewer, checks ownership and post visibility, then 302s to a 60-second signed URL. It refuses `Authorization` headers deliberately — the only client that matters is an `<img>`, which cannot send one. Authorisation rides on a dedicated cookie, `SameSite=Lax` not `Strict`, since `Strict` is never sent on subresource loads.

**The error handler echoed the database.** It returned `err.message` verbatim, which for a PostgREST failure is raw schema — table, column and constraint names — handed to whoever triggered the error. It looked unreachable, since `asyncHandler` sanitises; but 15 routes are unwrapped and land in the global handler directly, so fixing only the wrapped path would have repeated the partial coverage that caused the bug. Both handlers now share one responder, and the regression test uses an **unwrapped** route — one going through `asyncHandler` would have passed with the leak intact.

**`POST /api/auth/generate-password` was unauthenticated and unlimited.** A pre-login endpoint doing real work with no rate limit: free CPU, and a way to confirm the API is up and unthrottled. It now carries the same limiter as the other pre-auth endpoints. `protect` is not an option — the forgot-password screen calls it before login.

**`email_verified` was set at registration and enforced nowhere.** One consumer in the whole codebase — the weekly digest filter. Making it mean something needed the backfill first — 29 accounts, 1 verified, so a gate without grandfathering is a 96% lockout: an outage, not a fix. Migration `018` grandfathered the 28 with a **hardcoded cutoff**, because the obvious `WHERE email_verified = false` would, re-run later, silently grandfather every account created since — switching the gate off for exactly the accounts it exists to catch. The gate covers three actions with a concrete cost: transfers (economic value), reports (a human's attention), AI routes (real money per call). Not gated: login, posting, payments, blocking — the last has a test keeping it open, since the people most likely to need it are new accounts.

---

## What's still open

- **Resolved — no integration test covered the URL the API actually returns** (now covered by `server/test/mediaUrlContract.test.mjs`). Found the hard way. Avatars 401'd in production for four rounds of investigation while every check passed, because `publicAssetUrl` prepended an absolute host — derived from `VERCEL_URL`, so a different one per deploy — to the relative `/api/media/` paths migration 017 had just created. Cross-origin means the host-scoped cookie is not sent, and an `<img>` cannot send an `Authorization` header instead. Every check read the *database* value and requested it directly: the database, the route and the cookie were each correct, and the seam between them was not. Fixed, with tests asserting on serialiser output under the environment conditions production actually has. The lesson generalises past this bug — probing components individually cannot find a fault that lives between them, and a green suite against a failing browser means the suite is blind, not that the browser is odd.
- **`storage_key` is empty** for rows written before migration 011 and by the multipart path; those objects can never be swept.
- **Video is stored, never transcoded.**
- **Staging is paused.** The `nexora-staging` Supabase project pauses after a week idle on the free tier, so it is not yet a step before production.
- **In a non-production build the environment banner covers the top navbar**, so its links cannot be clicked. Production does not render the banner.

## What I would do next

1. **Make staging the default path to production.** The runbook is in [docs/staging.md](docs/staging.md). The bucket flip and media proxy were verified against production because there was nowhere else; every incident in the first month was found by audit or in production — none before deploy.
2. **Fix the banner overlapping the navbar** in non-production builds, then extend the end-to-end suite past the session and posting.

---

## Project structure

```
nexora/
├── client/                 React 19 + Vite SPA
│   ├── src/pages/          one file per route
│   ├── src/components/     shared UI (ui/ holds the primitives)
│   ├── src/hooks/          infinite scroll, optimistic updates, unread count, …
│   ├── src/services/       API client, Realtime, uploads
│   ├── src/i18n/           interface translations
│   ├── e2e/                Playwright specs and the stateful mock API
│   ├── scripts/check-env.js  build-time guard against leaked secrets
│   └── vercel.json         static hosting + /api rewrite
├── server/                 Express API (CommonJS)
│   ├── index.js            boot checks, middleware, router mounting, serverless handler
│   ├── routes/             one router per resource
│   ├── middleware/         auth, admin, Postgres-backed rate limits, verified-email gate
│   ├── utils/              tokens, TOTP, storage, quota, observability, …
│   ├── db/migrations/      numbered raw-SQL migrations
│   ├── scripts/            backup, migration runner, smoke, schema and bucket checks
│   ├── test/               Vitest + Supertest suite (fake Supabase in test/helpers)
│   └── vercel.json         serverless build + cron schedule
├── docs/                   decisions (ADRs), runbooks, retrospective, screenshots
├── deploy/render.yaml      alternative Render blueprint for the API
└── .github/workflows/      CI and nightly encrypted backup
```

---

## Local setup

**Prerequisites:** Node 20+, and a Supabase project (the free tier is enough).

```bash
npm run install-all
cp server/.env.example server/.env   # Supabase URL + keys, JWT_SECRET (32+ chars)
npm run dev                          # server :5000, client :5173
```

The API needs a Supabase project (the free tier is enough); without its keys it refuses to start. Apply the migrations in order: `cd server && npm run migration:runner -- --fresh`, then paste the generated file into the Supabase SQL Editor.

```bash
cd server && npm test                # no database required
cd client && npm test                # incl. a mount smoke test for every route
cd client && npm run test:e2e        # Playwright: builds, serves, drives a browser
cd server && CONTRACT_DB_URL=postgres://… npm run test:contract   # SQL against a throwaway Postgres
cd server && npm run check:buckets   # fails if any bucket is publicly readable
cd client && npm run check:env       # fails if a secret is exposed to the build
```

The server suite injects a fake PostgREST client that also stubs Storage, so nothing touches a real database. Coverage is weighted toward what is expensive to get wrong: payment signature verification, TOTP vectors, refresh-token rotation and reuse detection, query counts asserted flat against N+1, and the error contract. Each guard was mutation-checked — remove it, confirm its test goes red.

On Windows, `start.bat` opens the server and client in two terminals. Other useful scripts: `npm run check` at the root (lint, build, smoke), `cd server && npm run verify:supabase` (schema check), `npm run verify:functions` (race-guard functions present).

---

## Environment variables

`server/.env.example` and `client/.env.example` are the source of truth and explain each value. Summary:

**Server — required**

| Variable | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database and storage. The server refuses to start without them |
| `JWT_SECRET` | Signs access tokens; 32+ characters, checked at boot |
| `CLIENT_URL` | Frontend origin(s), comma-separated; feeds the CORS allowlist |

**Server — optional**

| Variable | Purpose |
|---|---|
| `CORS_EXTRA_ORIGINS` | Extra exact origins (e.g. a preview deploy) |
| `USE_SUPABASE_STORAGE` | `true` to store media in Supabase Storage |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payments; placeholder keys mean mock checkout (refused in production) |
| `RAZORPAY_PLAN_BRONZE`, `_SILVER`, `_GOLD` | Razorpay plan ids; a plan with one renews monthly |
| `ALLOW_MOCK_PAYMENTS` | `true` re-opens mock checkout in production, for staging only |
| `ANTHROPIC_API_KEY` | Enables AI assists |
| `SUPABASE_JWT_SECRET` | Mints short-lived Realtime tokens |
| `MFA_SECRET_KEY` | Encrypts stored TOTP secrets; set before real users enrol |
| `CRON_SECRET` | Authenticates the scheduled jobs |
| `EMAIL_USER`, `EMAIL_PASS` | SMTP for verification and digest mail |
| `APP_ENV` | `production`, `staging`, … (not `NODE_ENV`) |
| `SENTRY_DSN` | Error monitoring |
| `PUBLIC_API_URL` | Stable absolute API URL, only if something needs one |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS` | Session lifetimes (defaults 15m / 30 days) |
| `RATE_LIMIT_API`, `_AUTH`, `_SENSITIVE`, `_WRITE`, `_AI`, `_UPLOAD` | Rate-limit overrides |
| `BACKUP_PASSPHRASE` | Encrypts backups (`npm run backup`) |

**Client**

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Leave empty — dev uses the Vite proxy, production uses the Vercel rewrite |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Live notifications (anon key only, never service role) |
| `VITE_ENVIRONMENT` | Build label; anything other than `production` shows the environment banner |

---

## Deployment

Two Vercel projects deploy from `main`: the client (static Vite build) and the API (`server/`, one serverless handler plus cron). The full runbook is [docs/deploy.md](docs/deploy.md); [docs/staging.md](docs/staging.md) covers the staging project and [docs/go-live.md](docs/go-live.md) the launch checklist. `deploy/render.yaml` is an alternative blueprint for running the API as a long-lived process on Render.

CI (`.github/workflows/ci.yml`) runs on every push and pull request to `main`: server tests, SQL contract tests against a real Postgres 16, client tests + lint + build, Playwright end-to-end, and a migration sanity check.

## Documentation

- **Architecture decisions** — [docs/decisions/](docs/decisions/)
  - [0001 — User serialisation is an allowlist](docs/decisions/0001-user-serialisation-is-an-allowlist.md)
  - [0002 — A linter is only worth what it is configured to catch](docs/decisions/0002-lint-must-be-configured-to-look.md)
  - [0003 — "The check passed" and "the check ran" are different claims](docs/decisions/0003-verify-that-the-check-ran.md)
  - [0004 — A fake may not be the only thing that runs the logic](docs/decisions/0004-a-fake-may-not-be-the-only-thing-that-runs-the-logic.md)
  - [0005 — A connection proves something is listening, not which thing](docs/decisions/0005-a-connection-proves-something-is-listening-not-which-thing.md)
  - [0006 — Keep the racy fallbacks for now, on purpose](docs/decisions/0006-keep-the-racy-fallbacks-until-production-is-watched.md)
- [What a month of audits found](docs/retrospective-2026-08.md)
- [Supabase setup](docs/supabase-setup.md) · [Naming conventions](docs/naming-conventions.md) · [Turning Nexora into a phone app](docs/mobile-app.md)

---

## License

MIT
