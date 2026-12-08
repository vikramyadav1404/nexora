# Environment variables

Moved from the README.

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
| `ALERT_EMAIL` | Where scheduled-job alerts go (defaults to `EMAIL_USER`) |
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
