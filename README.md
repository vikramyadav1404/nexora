# Nexora

[![CI](https://github.com/vikramyadav1404/nexora/actions/workflows/ci.yml/badge.svg)](https://github.com/vikramyadav1404/nexora/actions/workflows/ci.yml)
[![Nightly encrypted backup](https://github.com/vikramyadav1404/nexora/actions/workflows/backup.yml/badge.svg)](https://github.com/vikramyadav1404/nexora/actions/workflows/backup.yml)
![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Postgres](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

 **Live:** [nexora.vikramyadav.me](https://nexora.vikramyadav.me)
 
A social feed and Q&A platform built around one constraint: your daily posting allowance is a function of your network size, not your subscription. An account with no connections can post nothing; ten or more connections unlocks unlimited. Consumption and participation precede broadcast, the inverse of how most feeds onboard. Everything else — Spaces, points, subscriptions — gives that constraint something to sit on.

![Nexora demo: log in, the feed, publishing a post, Q&A and the leaderboard](docs/images/demo.gif)

<sub>Demo recorded against made-up data — every name in it is fictional.</sub>

## Highlights

- **Posting allowance depends on your network, not your plan.** The daily post limit is derived from friends + follows and enforced in Postgres with a row lock (`SELECT … FOR UPDATE`), so concurrent requests cannot exceed it.
- **Rate limiting that works on serverless.** Counters live in Postgres and are updated through one atomic RPC, so every serverless instance shares them. If the database is unreachable the limiter deliberately fails open (see `server/middleware/rateLimit.js`).
- **Private media.** Storage buckets are private; media is served through an authorising redirect to a short-lived (60-second) signed URL.
- **Audit log in the database.** Audit rows are written by database triggers, so no application code path can skip them.
- **Self-audited security.** I audited my own codebase and fixed what I found, including a service-role key in the browser bundle, credentialed CORS on `*.vercel.app`, and a nightly job that would have deleted every attachment. Full write-up: [docs/security-audit.md](docs/security-audit.md).
- **CI on every push to `main` and every pull request:** server tests (Vitest + Supertest), SQL contract tests against a real Postgres 16, client tests, Playwright end-to-end and a migration sanity check.

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Features and status](#features-and-status)
- [Architecture](#architecture)
- [Key decisions](#key-decisions)
- [Security work](#security-work)
- [What's still open](#whats-still-open)
- [My role and how this was built](#my-role-and-how-this-was-built)
- [What I learned](#what-i-learned)
- [Local setup](#local-setup)
- [Documentation](#documentation)
- [License](#license)

---

## Screenshots

![Nexora](docs/images/hero.png)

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

## Features and status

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

| Area | What it does | Status and notes |
|---|---|---|
| Feed and social | Posts, comments, likes, shares, bookmarks; friend requests (send, accept, decline, remove) and one-way follows; people suggestions; Spaces — topic hubs to browse and follow | Implemented. Images and video are attached straight to storage |
| Onboarding by interest | New accounts pick interests and follow interest hubs, so there is something to read before there is anything to post | Implemented |
| Q&A | Questions, answers, voting, accepted answers | Implemented |
| Points and badges | Points, badges, leaderboard, point transfers; challenges with progress and check-in | Implemented — transfer is a DB transaction, not app logic; votes and answer awards move points in the same transaction as their row |
| Network-size posting quota | Daily post limit from friends + follows (table above) | Implemented — Postgres row lock |
| Subscriptions and checkout | Plans change the daily question limit; short free trial of a paid plan | Implemented — plans with a Razorpay plan id renew monthly on Razorpay Subscriptions (grace period on a failed renewal, access ends when retries run out, cancelling keeps the paid period); billing webhooks are applied exactly once and in order. Other plans use a one-time 30-day checkout. Razorpay is in test mode |
| Search | Search across content, typo-tolerant | Implemented — ranked in SQL, keyset-paged on `(rank, created_at, id)`; a query that is only a typo still matches, via word similarity |
| Media upload and serving | Avatars, covers (cropped in the browser) and post attachments | Implemented — direct-to-storage PUT, authorising redirect on read |
| Notifications | Live unread badge, mark one or all read | Implemented via Supabase Realtime |
| Account | Email verification, forgot / change password, password generator, account deletion | Implemented — verification is enforced on three actions (transfers, reports, AI routes) |
| Two-factor auth | Authenticator-app TOTP plus backup codes | Implemented — hand-rolled, checked against the RFC 6238 SHA-1 test vectors |
| Safety and admin | Block users, report content; admin console for reports, bans, audit log and stats | Implemented — `audit_logs` is written by database triggers, so no application code path can skip it; append-only; admin actions attributed to the admin |
| AI assists | Draft an answer, improve a question, suggest tags, summarise a thread, triage moderation | Implemented, optional — no-ops without `ANTHROPIC_API_KEY` |
| Weekly digest email | Digest built from the user's interests | Implemented, optional — no-ops without SMTP |
| Interface | Language switch (English, Hindi, Spanish, Portuguese, Chinese, French), light and dark themes, installable as a PWA | Implemented |
| Migration ledger | | Implemented — migration `019` records every applied file; production refuses to boot if a race-guard function is missing |
| Cron dry-run and circuit breaker | | Implemented — the manual sweep is dry by default, and any run that would delete more than 25% of what it scanned is refused |
| Frontend tests | | Every route is mount-tested against fixtures (a guard fails CI if a route is added without one), plus unit tests. Playwright drives login, the refresh-token cycle, logout and posting (including the direct-to-storage upload) in a real browser |
| Backups | | Implemented — nightly in GitHub Actions, encrypted (AES-256-GCM) before upload |
| Video transcoding | | **Not built.** Video is stored and served untouched |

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

## Key decisions

Architecture decision records, in [docs/decisions/](docs/decisions/):

- [0001 — User serialisation is an allowlist](docs/decisions/0001-user-serialisation-is-an-allowlist.md)
- [0002 — A linter is only worth what it is configured to catch](docs/decisions/0002-lint-must-be-configured-to-look.md)
- [0003 — "The check passed" and "the check ran" are different claims](docs/decisions/0003-verify-that-the-check-ran.md)
- [0004 — A fake may not be the only thing that runs the logic](docs/decisions/0004-a-fake-may-not-be-the-only-thing-that-runs-the-logic.md)
- [0005 — A connection proves something is listening, not which thing](docs/decisions/0005-a-connection-proves-something-is-listening-not-which-thing.md)
- [0006 — Keep the racy fallbacks for now, on purpose](docs/decisions/0006-keep-the-racy-fallbacks-until-production-is-watched.md)

---

## Security work

Eight findings from auditing my own codebase, each fixed. The full write-up — what was wrong, why it mattered, what it is now — is in [docs/security-audit.md](docs/security-audit.md); the two that changed how the project works are recorded as decisions in [docs/decisions/](docs/decisions/), and [what a month of audits found](docs/retrospective-2026-08.md) covers the pattern underneath all of them.

| Finding | Now |
|---|---|
| The service-role key was reachable from the browser bundle | Server-side only; the client build fails if a `VITE_` variable holds a secret |
| JWT verification fell back to a hardcoded secret | Throws instead; boot requires a 32+ character secret |
| CORS allowed any `*.vercel.app` origin with credentials | Exact allowlist, localhost only outside production |
| The nightly cron would have deleted every attachment | Explicit kind map, failed reads throw, dry-run mode and a 25% circuit breaker |
| Storage buckets were public | Private buckets behind an authorising redirect to signed URLs |
| The error handler echoed database errors | One shared responder for wrapped and unwrapped routes |
| A pre-login endpoint was unauthenticated and unlimited | Rate-limited like the other pre-auth endpoints |
| `email_verified` was set but never enforced | Existing accounts grandfathered; enforced on transfers, reports and AI routes |

---

## What's still open

- **`storage_key` is empty** for rows written before migration 011 and by the multipart path; those objects can never be swept.
- **Video is stored, never transcoded.**
- **Staging is paused.** The `nexora-staging` Supabase project pauses after a week idle on the free tier, so it is not yet a step before production.
- **In a non-production build the environment banner covers the top navbar**, so its links cannot be clicked. Production does not render the banner.

## What I would do next

1. **Make staging the default path to production.** The runbook is in [docs/staging.md](docs/staging.md). The bucket flip and media proxy were verified against production because there was nowhere else; every incident in the first month was found by audit or in production — none before deploy.
2. **Fix the banner overlapping the navbar** in non-production builds, then extend the end-to-end suite past the session and posting.

---

## My role and how this was built

Solo project: I designed the product rules and data model, built the client and API, wrote the migrations and tests, set up CI and deployment, and ran the security audit above.

I used Claude (Anthropic) as a coding assistant during development, for parts of the implementation, tests, debugging and review. The product rules, architecture and security decisions are mine and are recorded in the ADRs; I reviewed and tested every change before merging and can walk through any part of the codebase.

---

## What I learned

- **Test a scheduled job the way the scheduler calls it.** The nightly maintenance and the weekly digest never ran on schedule: Vercel Cron triggers jobs with a GET, and the routes only accepted POST. Calling them by hand with POST worked, so nothing looked wrong. The routes now accept both, and a test reads the cron paths from `server/vercel.json` and checks that each one answers a GET.
- **A failure to read data must never be treated as "no data".** The media sweep compares stored files with the keys the database still references. When that lookup failed, the error became an empty list, and against an empty list every file looks orphaned. A failed lookup now throws, the manual sweep is dry by default, and a circuit breaker refuses any run shaped like a mass deletion.
- **A green check is not the same as a check that ran.** At one point CI never ran the client tests, the SQL contract suite skipped itself because no database URL was set, and a billing test depended on a hardcoded date, so it started failing on its own once that date passed. [ADR 0003](docs/decisions/0003-verify-that-the-check-ran.md) makes it a rule that a check is not trusted until its failure path has been seen; the contract suite now fails instead of skipping, and that billing test now dates itself from today.
- **Each component can be correct while the seam between them is wrong.** Avatars failed in production while every individual check passed: the API returned absolute URLs on a different host, so the browser never sent the media cookie. Probing the database, the route and the cookie one at a time could not find it; a test on the URL the API actually returns now does.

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

## Documentation

| Topic | Where |
|---|---|
| API reference (every router and what it covers) | [docs/api-reference.md](docs/api-reference.md) |
| Environment variables | [docs/environment-variables.md](docs/environment-variables.md) |
| Scheduled jobs and backups | [docs/scheduled-jobs.md](docs/scheduled-jobs.md) |
| Project structure | [docs/project-structure.md](docs/project-structure.md) |
| Security audit, in full | [docs/security-audit.md](docs/security-audit.md) |
| Deploying — two Vercel projects deploy from `main`: the client (static Vite build) and the API (`server/`, one serverless handler plus cron); `deploy/render.yaml` is an alternative blueprint for running the API as a long-lived process on Render | [docs/deploy.md](docs/deploy.md) · [staging](docs/staging.md) · [go-live checklist](docs/go-live.md) |
| Supabase setup | [docs/supabase-setup.md](docs/supabase-setup.md) |
| Retrospective | [What a month of audits found](docs/retrospective-2026-08.md) |
| Other | [Naming conventions](docs/naming-conventions.md) · [Turning Nexora into a phone app](docs/mobile-app.md) |

CI (`.github/workflows/ci.yml`) runs on every push and pull request to `main`: server tests, SQL contract tests against a real Postgres 16, client tests + lint + build, Playwright end-to-end, and a migration sanity check.

---

## License

MIT
