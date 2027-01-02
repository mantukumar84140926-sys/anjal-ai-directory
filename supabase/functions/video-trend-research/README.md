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
