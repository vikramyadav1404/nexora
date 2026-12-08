# Scheduled jobs

Moved from the README.

On Vercel's Hobby plan a cron job runs at most once a day and may fire anywhere within its scheduled hour, so maintenance is combined into one daily run (`server/vercel.json`). Vercel triggers cron paths with an HTTP GET, so the cron routes accept GET (and POST for manual runs) and check `CRON_SECRET` either way; `server/test/cronMethods.test.mjs` covers this.

| Schedule (UTC) | Endpoint | Does |
|---|---|---|
| Daily, within 03:00–03:59 | `/api/cron/daily` | Expires abandoned checkouts, clears old rate-limit rows, sweeps orphaned media (behind the 25% breaker), prunes old refresh tokens |
| Monday, within 09:00–09:59 | `/api/cron/weekly-digest` | Emails the weekly digest |
| Nightly 02:17 (GitHub Actions) | `.github/workflows/backup.yml` | Full encrypted backup, kept 14 days |

The individual jobs can also be run by hand: `POST /api/cron/sweep-transactions`, `/sweep-rate-limits`, and `/sweep-media` (dry unless confirmed). `/api/cron/keepalive` needs no secret, so a free uptime monitor can keep the database from pausing.

When a scheduled job fails, or the media sweep's circuit breaker refuses a run, the job logs a structured `scheduled-job-problem` line, reports to Sentry if `SENTRY_DSN` is set, and emails `ALERT_EMAIL` (or `EMAIL_USER`). See `server/utils/jobAlerts.js`.
