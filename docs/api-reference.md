# API reference

Moved from the README. Every router is mounted in `server/index.js`.

Unless marked otherwise, routes need an access token (`Authorization: Bearer …`).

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
