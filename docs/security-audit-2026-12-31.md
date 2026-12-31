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

Caller mapping confirmed the 11 listed SEO/GSC tables are accessed by server-side Edge Functions using the service-role client; no browser-side `.from()` calls were found for these tables in the current source tree. A separate migration now revokes `anon`/`authenticated` grants and preserves service-role access. It is committed to the security branch only and has not been applied to production.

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

Implemented on the security branch: a 256-bit browser-generated management token, SHA-256-only database storage, token-required status/unsubscribe, constant-time hash comparison, streamed 16 KB request cap, known browser push-service host allowlisting, key-format validation, trusted Cloudflare `cf-connecting-ip` rate limiting (ignores client-controlled `X-Forwarded-For` and `X-Real-IP`), indexed one-day rate-limit cleanup, and delivery-time endpoint revalidation for legacy rows. Existing subscriptions without a management token are disabled by the staged migration until users explicitly resubscribe. Deno unit tests cover push host allowlisting, spoofed forwarded-IP headers, and constant-time hash comparison. CI type-checks the GSC sync, URL inspection, daily push, GSC diagnostics, and SEO/autopilot workers. The SEO audit worker is syntax/format checked rather than type-checked because the upstream Supabase Edge runtime declaration pulls an optional OpenAI npm type dependency that Deno cannot resolve in this CI context; CodeQL still analyzes the source. Legacy subscriptions without a token are not remotely unsubscribed; the UI asks the subscriber to remove the old browser subscription and subscribe again. The database migration, client and Edge Function are staged together in PR #116; none have been applied/deployed to production.

### Supabase advisor findings and additional privilege audit
- Read-only catalog audit confirms all 24 public base tables have RLS enabled; 14 have no policies (including internal SEO/GSC state and notification outbox). Those 14 deny row access under RLS; their extra browser grants were separately revoked as defense in depth. A final staged migration adds explicit `USING (false)` / `WITH CHECK (false)` policies to these backend-only tables, eliminating the ambiguous no-policy linter state without granting browser access.
- **Additional high-priority finding:** read-only privilege checks confirmed `anon` and `authenticated` have `USAGE` on schema `net` and `EXECUTE` on `net.http_get` and `net.http_post` (pg_net 0.20.4). These are server-side outbound HTTP functions and should not have unnecessary browser-role grants. The current PostgREST exposed-schema configuration could not be confirmed through the available project interface, so direct browser API reachability is **not established**; the security-branch migration removes the excess grants as least-privilege hardening while preserving trusted backend/worker access. **This revocation is staged only; production privileges remain unchanged until the migration is applied.**
- A dependency query found pg_net's own extension objects and the Supabase `extensions.grant_pg_net_access()` event-trigger function, but no custom application function depending on pg_net was found. Because Supabase owns this event-trigger function and extension relocation can affect managed behavior, the extension itself is not moved in this PR.
- Leaked-password protection is disabled — enable in Supabase Auth dashboard after confirming sign-in policy and testing signup/password reset.

### Vercel headers
Existing config had `X-Content-Type-Options: nosniff` and `Referrer-Policy`. This branch adds HSTS (one-year max-age), `X-Frame-Options: DENY`, and a restrictive Permissions-Policy. No CSP is added yet because the app's scripts, analytics, and push flows need an allowlist inventory to avoid breaking production.

### Dependencies and repository
The repository does not track a package lockfile. The security workflow therefore generates a temporary lockfile during each run, installs with `npm ci`, then runs `npm audit --audit-level=high`, lint and build. On 31 Dec 2026, the first run identified 10 vulnerabilities (8 moderate, 1 high, 1 critical), including vulnerable React Router, Vite/esbuild, and minimatch dependency paths. The security branch upgraded `react-router-dom` to `^7.18.8`, Vite to `^6.4.6`, and `@typescript-eslint/parser` / `@typescript-eslint/eslint-plugin` to `^8.79.0`. The follow-up CI run reported **0 vulnerabilities** and passed npm audit, lint, and production build. CodeQL analysis, catalog validation, and SEO Autopilot function checks also passed on commit `02689577cb8ebd3d7396c33342c37b1c3a9163f7`. Because the lockfile is generated at run time rather than committed, dependency resolution can still change between runs; committing a reviewed lockfile is a separate maintainability improvement.

### Monitoring snapshot
Supabase logs queried for the latest available 24-hour window: 1,248 edge log events, 884 Postgres events, 290 function events, 147 function-edge events, 72 PgBouncer events, 5 Auth events, and 4 Auth audit events. Inspection of both flagged Postgres events confirmed they are `permission denied for table tool_reviews` errors from PostgREST authenticated SELECT requests (SQLSTATE 42501), not evidence of an attack. The server hint explicitly identifies the missing SELECT grant. The scoped review-grants migration in PR #116 addresses the cause. No Supabase log alert destination or automated remediation is configured by this read-only query. GitHub-side dependency alerts, CodeQL scanning, and weekly security checks are staged in the PR.

## Next required verification
1. CI, CodeQL, catalog validation, SEO Autopilot function checks, and Vercel preview build have passed on the current security branch.
2. Test public submission/review/favorite/event paths using anon and authenticated clients.
3. Apply the staged internal-table grant revocation and push-subscription migrations only after review; then deploy the updated push Edge Function and client and test all service-role workers and push flows.
4. Verify security headers and application routes on the current preview; production remains unchanged. The latest push-security test workflow must pass before rollout.
5. Enable leaked-password protection after signup/reset testing, and move `pg_net` only after dependency checks.
6. Configure a Supabase log alert destination; no alert destination is currently connected.


### Edge Function inventory and source-control coverage
- Production Edge Function inventory shows 14 active functions; 13 have `verify_jwt=false` and rely on custom-secret or authenticated-user checks, while `gsc-connection-test` has `verify_jwt=true`. The user-facing `ai-tool-doctor-recheck` and `admin-review-moderation` functions validate Supabase user sessions; scheduled workers use stored secret hashes or the dedicated push cron secret. The GSC diagnostics function now additionally enforces the Anjal admin email allowlist, preventing any signed-in user from listing the connected Search Console properties.
- A source-control gap was found: `gsc-search-analytics-sync`, `gsc-url-inspection-sync`, and `send-daily-push` were deployed in Supabase but absent from the GitHub repository. Their current deployed source has now been added to the security branch; the two GSC workers use constant-time secret-hash comparison, and the daily push worker now validates stored endpoint hosts before delivery and compares its cron bearer token in constant time.
- Production cron jobs that call `net.http_post` run as the `postgres` role. This is why the pg_net extension is not relocated in this change: moving its schema would require coordinated updates to scheduled jobs and Supabase-managed integrations. The staged migration only removes browser-role access and preserves backend/worker access.
- Read-only function logs for the existing push endpoint show Supabase/Cloudflare-provided `cf-connecting-ip` values are present for real invocations. The limiter therefore uses only that header and fails closed if absent; it never falls back to client-controlled forwarding headers.
### Public-table and default-privilege audit
- Read-only privilege checks across all 24 public base tables found broad browser grants inherited/directly present on internal SEO/GSC tables and on public insert-only tables. In particular, `anon`/`authenticated` had `TRUNCATE`, `MAINTAIN`, and other table privileges on 11 internal SEO/GSC tables plus `tool_events`, `tool_submissions`, and `tool_claims`. RLS does not protect `TRUNCATE` or `MAINTAIN`; this is why explicit table-level revocation is required.
- The staged migrations revoke all browser privileges (including inherited `PUBLIC` grants) from internal tables, then regrant only the exact table operations required by the app. Public directory reads are SELECT-only; submissions/claims/analytics are INSERT-only; favorites and preferences receive owner-scoped privileges; reviews receive the scoped permissions required by existing RLS policies.
- `postgres`-owned default privileges in `public` were also granting broad table, sequence, and function privileges to `anon` and `authenticated`. The new migration removes those defaults for future `postgres`-created objects. `supabase_admin` defaults are left untouched because current application tables are all owned by `postgres` and changing managed-role defaults could affect Supabase-managed objects.
- Existing `tool_events`, `tool_submissions`, and `tool_claims` RLS policies accepted unbounded public inserts. The staged policy migration limits event names, metadata size, and form-field lengths. It also aligns the claim and submission UI payload field names with the actual live table schema (`name/email/role` for claims and `email` for submissions).
