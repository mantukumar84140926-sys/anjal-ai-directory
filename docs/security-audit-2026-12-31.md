# Anjal AI security audit — 31 Dec 2026

## Scope and safety
Read-only review of the connected Supabase project, deployed Edge Function source, and GitHub repository branch `feature/all-plus-roadmap-phase0`. No production database grants, RLS policies, Auth settings, or Edge Functions were changed. No secrets were read or copied.

## Findings

### High priority — browser-facing table grants are broader than the intended RLS access model
The public schema has 14 tables with RLS enabled. Several operational tables have no policies but still retain broad table grants to `anon` and `authenticated`. RLS currently denies row access when no policy exists, but the grants are unnecessary attack surface and can cause unsafe exposure if RLS is later disabled or a permissive policy is added.

Tables with no policies and broad grants observed:
- `gsc_search_analytics_daily`
- `gsc_url_inspection_cursor`
- `gsc_url_inspection_status`
- `seo_autopilot_daily_reports`
- `seo_autopilot_recommendations`
- `seo_competitor_pages`
- `seo_competitor_sources`
- `seo_content_change_proposals`
- `seo_internal_link_proposals`
- `seo_release_backups`
- `seo_sitemap_submission_log`

Tables with explicit deny-all policies or no grants include `ai_tool_autopilot_config`, `ai_tool_discovery_runs`, `push_subscriptions`, `seo_autopilot_issues`, and `seo_autopilot_runs`; `ai_tool_publish_notification_outbox` has no grants and no policies.

Do not blanket-revoke yet. Verify each Edge Function, scheduled worker, SQL function, and dashboard path uses service-role or a controlled server path; then add a migration that revokes browser grants on confirmed internal-only tables and test every feature.

### Existing intentionally public flows
- `ai_tool_discoveries`: public SELECT only where `publication_status = 'published'`.
- `tool_reviews`: public read only approved reviews or own rows; authenticated users can insert/update/delete only their own pending reviews.
- `tool_favorites`: owner-scoped authenticated policies.
- `user_preferences`: owner-scoped authenticated policies.
- `tool_submissions` and `tool_claims`: anonymous/authenticated INSERT policies restricted to pending status; review for spam controls and ensure no unintended SELECT/UPDATE/DELETE grant is relied on.
- `tool_events`: public INSERT policy uses `WITH CHECK (true)`; validate payload shape, size, and rate limits in the ingestion path.

### Review table grants mismatch
A focused read of Postgres logs found repeated `permission denied for table tool_reviews` errors on authenticated PostgREST SELECT requests. The live grants inspection showed `authenticated` had DELETE but lacked SELECT, INSERT, and UPDATE, despite the component relying on public approved-review reads, own-review reads, and authenticated pending-review submissions. Existing RLS policies correctly scope those operations. A migration was added to this security branch to restore only the grants required by the current UI while keeping RLS as the row-level authorization boundary. This migration has not been applied to production.

### Push subscription endpoint
The deployed `push-subscriptions` Edge Function has JWT verification disabled and uses the service-role key. CORS restricts browser origins, but CORS is not authentication. Its public actions include config, status, subscribe, and unsubscribe. Unsubscribe deletes by endpoint alone, so anyone who obtains a subscription endpoint can disable it. The config action is intentionally public for the VAPID public key, but it should be rate-limited.

Recommended fix: issue a cryptographically random per-subscription management token in the browser, store only its SHA-256 hash beside the subscription, require that token for status/unsubscribe, compare hashes in constant time, cap request body size, validate endpoint host/protocol and key lengths, and add per-IP/action rate limiting at an edge gateway. Do not deploy this until a backward-compatible schema migration and client rollout are tested together.

### Supabase advisor findings
- 14 RLS-enabled tables with no policies (some are internal tables with no browser grants; the linter finding is not itself proof of public exposure).
- `pg_net` installed in `public` schema — move only after checking extension dependencies and supported schema relocation.
- Leaked-password protection is disabled — enable in Supabase Auth dashboard after confirming sign-in policy and testing signup/password reset.

### Vercel headers
Existing config had `X-Content-Type-Options: nosniff` and `Referrer-Policy`. This branch adds HSTS (one-year max-age), `X-Frame-Options: DENY`, and a restrictive Permissions-Policy. No CSP is added yet because the app's scripts, analytics, and push flows need an allowlist inventory to avoid breaking production.

### Dependencies and repository
The repository tree did not contain a package lockfile, so a reproducible dependency audit is not currently possible. The new scheduled CI job runs npm audit, lint, and build; first run may reveal transitive dependency vulnerabilities or the need to commit a lockfile. CI is read-only with contents permission.

### Monitoring snapshot
Supabase logs queried for the latest available 24-hour window: 1,248 edge log events, 884 Postgres events, 290 function events, 147 function-edge events, 72 PgBouncer events, 5 Auth events, and 4 Auth audit events. A simple keyword scan found 2 potentially suspicious Postgres log messages; inspect their full details before treating them as incidents. No alerting or automated remediation was enabled by this read-only query.

## Next required verification
1. Map every internal table to exact Edge Function/RPC caller and confirm service-role usage.
2. Test public submission/review/favorite/event paths using anon and authenticated clients.
3. Implement subscription management token + rate limit as a coordinated DB/client/function change.
4. Commit a package lockfile and remediate npm audit findings; current CI creates a temporary lockfile because the repository does not yet track one.
5. Verify new Vercel headers on a preview deployment before production.
6. Enable leaked-password protection and move pg_net only after dependency checks.
