# Project structure

Moved from the README.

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
