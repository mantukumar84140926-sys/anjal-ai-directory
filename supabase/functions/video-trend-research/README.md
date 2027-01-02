# AI Video Trend Studio — free trend research worker

## Purpose
Collects early AI-video and creative-generation discussion signals from the public Hacker News Algolia Search API. It is designed as a no-paid-API starting source.

## Required private environment
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VIDEO_TREND_CRON_SECRET`

## Invocation
POST with header `x-video-trend-secret`. The body is not used. The function searches a fixed set of six queries over the previous 72 hours.

## Safety and limits
- Only the fixed HTTPS Hacker News Algolia endpoint is fetched. Redirects are rejected and each request has a timeout.
- Candidate source links are canonical Hacker News item URLs, not arbitrary links from story content.
- Text from search results is untrusted input and is stored only as a draft.
- Duplicate detection uses a SHA-256 hash; unique constraints provide a second guard.
- Research runs are recorded in the private pipeline ledger.
- The score is an early-signal heuristic based on recency, community points/comments and query overlap. It is not a verified virality metric.
- This worker does not translate, generate media, verify licences, or publish.
- It is not scheduled automatically yet. A scheduler must be configured only after the migration and function are separately reviewed and deployed.

## Daily orchestration
A guarded GitHub Actions workflow is included at `.github/workflows/video-trend-daily-research.yml`. It is scheduled for 10:00 Asia/Kolkata and can also be manually dispatched.

The workflow safely skips if either GitHub Actions repository secret is missing:
- `SUPABASE_URL`
- `VIDEO_TREND_CRON_SECRET`

For an actual run, both Edge Functions must first be deployed and the database migration applied. Configure `VIDEO_TREND_CRON_SECRET` as a private Edge Function secret in Supabase and as a GitHub Actions repository secret with the same value. Configure `SUPABASE_URL` only as a GitHub Actions repository secret; `SUPABASE_SERVICE_ROLE_KEY` belongs only in Supabase Edge Function secrets and must never be copied into GitHub Actions.

GitHub scheduled workflows run from the repository's default branch. This schedule will therefore become active only after the workflow is merged to the default branch. Until private secrets and deployed workers exist, the workflow is inert and does not publish anything.

## Deployment authentication mode
Deploy this function with Supabase Edge Function JWT verification disabled at the gateway (CLI: `supabase functions deploy video-trend-research --no-verify-jwt`). The function itself verifies the private `x-video-trend-secret` header using constant-time comparison. Do not expose or place the service-role key in the caller or GitHub Actions workflow.
