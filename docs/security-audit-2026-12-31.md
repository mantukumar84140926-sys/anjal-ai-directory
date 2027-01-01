# Anjal AI security audit — 31 Dec 2026

## Scope and release state
- Audited the live Supabase project, all 14 deployed Edge Functions, GitHub source, and Vercel preview.
- Six database migrations have now been applied to production and their repository filenames aligned with the recorded migration versions.
- The 12 changed Edge Functions have been redeployed and verified ACTIVE; the Vercel app changes remain in PR #116 and the Vercel production app has not yet been updated.
- No secret values were read or copied. Supabase Auth settings were not changed.

## Database and RLS — applied and verified
- Read-only catalog audit after rollout confirms **25/25 public base tables have RLS enabled**; zero public base tables have RLS disabled.
- The 14 backend-only tables that previously had RLS enabled but no policies now have explicit `USING (false)` / `WITH CHECK (false)` deny policies. The new push rate-limit table also has an explicit deny policy.
- Removed broad browser grants, including `TRUNCATE` and `MAINTAIN`, from 11 internal SEO/GSC tables and from public insert-only tables. The internal tables now have no `anon` or `authenticated` table privileges.
- Restored the exact browser grants required by existing app policies: published directory SELECT; public form/analytics INSERT only; owner-scoped favorites SELECT/INSERT/DELETE; reviews SELECT plus authenticated INSERT/UPDATE/DELETE; and owner-scoped preferences SELECT/INSERT/UPDATE.
- Removed `postgres`-owned default table, sequence and function privileges for `anon`/`authenticated` in `public`, preventing future application objects from inheriting broad browser grants.
- Post-migration privilege checks confirm browser roles have no `TRUNCATE` or `MAINTAIN` on the audited application tables.
- Six applied migration versions: `20261231060448`, `20261231060556`, `20261231060629`, `20261231060651`, `20261231060715`, and `20261231060738`.
- Supabase security advisor no longer reports the previous RLS-enabled/no-policy findings. Only two security warnings remain: `pg_net` installed in `public`, and Auth leaked-password protection disabled.

## Public forms and analytics
- Public insert policies now restrict event names to `page_view`, `tool_view`, and `tool_click`, metadata to object JSON up to 4 KB, and cap form field lengths.
- Claim and Submit UI payloads were corrected to match the live schema (`name/email/role` for claims and `email` for submissions). These frontend fixes remain in PR #116 until Vercel production deployment.

## Push subscriptions — database portion applied; function/client pending
- The production database now has the management-token hash column, hash-format constraint, service-role-only rate-limit table/RPC, and one-day cleanup index.
- The migration disabled **all 3 existing legacy subscriptions** because none had a management token. Their browsers must remove the old site subscription and opt in again after the new client/function rollout.
- New source code in PR #116 adds 256-bit browser-generated management tokens, SHA-256-only DB storage, constant-time comparison, supported push-host allowlisting, request-size limits, canonical-origin enforcement, trusted Cloudflare `cf-connecting-ip` rate limiting, duplicate-endpoint takeover protection, and delivery-time validation of stored endpoints.
- Deno unit tests cover push host allowlisting and spoofed forwarded-IP headers. The new push function and UI are not yet deployed.

## pg_net privilege limitation
- Read-only ACL inspection confirms `anon` and `authenticated` still have `USAGE` on schema `net` and `EXECUTE` on `net.http_get` / `net.http_post` through grants owned by Supabase's `supabase_admin` role.
- The connected migration role is `postgres`, which is not the owner/member of `supabase_admin`; its attempted `REVOKE` statements did not remove the owner-managed grants. The migration file has been corrected not to claim that this was fixed.
- The current PostgREST exposed-schema setting could not be read through the available project interface, so direct browser API reachability remains unconfirmed. No custom application function was found calling `net.http_*`.
- The pg_net extension is not relocated because active cron jobs call `net.http_post` and Supabase-managed integrations may depend on that schema. Removing the managed grants requires a Supabase platform-owner action; do not treat this item as resolved.

## Auth setting still pending
- Supabase Auth Leaked Password Protection remains disabled. It must be enabled in the Auth dashboard after signup/password-reset behavior is tested; the connected project-management tools do not expose this Auth setting.

## Edge Functions and source coverage
- All 14 deployed Edge Function sources are now present in the repository. Thirteen use `verify_jwt=false` with custom-secret, authenticated-user, or capability-token checks; `gsc-connection-test` uses `verify_jwt=true` and now additionally checks the Anjal admin email allowlist before returning Search Console property information.
- Ten secret-based workers use constant-time secret/hash comparison; user-authenticated functions validate Supabase sessions; push management uses the browser-held capability token.
- Updated source covers push subscription management/delivery, GSC sync and URL inspection, SEO/autopilot workers, and GSC diagnostics. All 12 changed functions are now **ACTIVE in production** with their existing JWT-verification settings preserved: `gsc-search-analytics-sync` v9, `gsc-url-inspection-sync` v8, `ai-tool-autopilot-discover` v30, `ai-tool-autopilot-verify` v33, `seo-competitor-gap-research` v8, `seo-content-optimizer` v11, `gsc-sitemap-submit` v8, `seo-release-worker` v7, `push-subscriptions` v23, `seo-autopilot-audit` v20, `send-daily-push` v22, and `gsc-connection-test` v16.

## Vercel headers and monitoring
- PR #116 adds HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, Referrer-Policy and restrictive Permissions-Policy headers. CSP is deferred until external script/analytics allowlists are verified.
- Daily npm audit/lint/build checks target the production branch; weekly CodeQL and Dependabot updates are configured for that branch.
- At code head `d2207987e737856e1a0de781b92ed5e126edf10b`, Security checks, AI Tool Autopilot checks, SEO Autopilot checks, Catalog Validation and CodeQL all passed. The SEO audit worker receives a Deno syntax/format check rather than a full type-check because an upstream Supabase Edge runtime declaration references an optional OpenAI npm type that Deno cannot resolve in this CI context.
- Vercel preview is READY but protected by Vercel access controls, so route/header smoke tests could not be completed on the preview. Production deployment remains pending.

## Remaining for the coordinated release
1. Re-run required GitHub checks after the final migration filename/documentation updates.
2. Merge PR #116 to `feature/all-plus-roadmap-phase0` to trigger the single Vercel production deployment.
3. Verify production routes/headers, DB grants and RLS, Edge Function versions, public submission/review/favorite flows, and live push subscribe/status/unsubscribe/delivery with a real browser.
4. Enable Leaked Password Protection in Supabase Auth after signup/reset testing.
5. Arrange a Supabase platform-owner action for the remaining pg_net ACL; do not move the extension without a cron/integration migration plan.
