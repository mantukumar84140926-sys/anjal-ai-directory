# All-Plus Roadmap — Phase 0 Baseline

Audit baseline: 2026-12-29  
Repository: `mantukumar84140926-sys/anjal-ai-directory`  
Working branch: `feature/all-plus-roadmap-phase0`  
Baseline branch: `main` (left unchanged)

## Existing systems to reuse

- Curated directory: `src/data/catalog/part1.ts` through `part10.ts`, combined by `src/data/tools.ts`.
- Automated discovery: Supabase `ai_tool_discoveries`, consumed by `src/hooks/useDirectoryTools.ts`.
- Generated build fallback: `src/data/autopilotTools.generated.json`.
- Existing deduplication: curated entries are filtered by normalized name and hostname+path in `src/data/tools.ts`; automated entries are filtered against curated and earlier automated entries by slug and hostname in `useDirectoryTools.ts`.
- Existing discovery/verification Edge Functions and catalog validation workflow are retained; no parallel discovery pipeline is proposed.
- Existing SEO build scripts, sitemap generation, GSC integration, analytics and Monetag integration are retained.

## Findings requiring Phase 0 attention

1. Deduplication rules were not identical across data sources. The curated catalog used hostname plus pathname and normalized name, while the automated merge used hostname only plus slug. This suppressed distinct products hosted on the same platform (for example, multiple products under a vendor domain) and could treat equivalent `www` URLs inconsistently.
2. The 1,000 curated source entries contain 63 groups with shared normalized hostnames. These are not automatically duplicates: multiple products legitimately share a vendor domain. Review must use normalized hostname plus pathname, slug and normalized name rather than hostname alone.
3. The previous catalog validator did not report duplicate normalized website identities and extracted fields independently before aligning them by array index.
4. The live Supabase `ai_tool_discoveries` table has a unique constraint on `normalized_domain`, and the existing discovery Edge Function upserts with `onConflict: normalized_domain`. This deliberately permits only one discovery per hostname, even when multiple products use distinct paths on that host. Fixing this requires a separately reviewed additive migration and Edge Function change; no live schema change is included in Phase 0.
5. Read-only snapshot on 2026-12-29: 947 discovery rows — 133 published+verified, 369 needs-review, and 445 discovered+pending. All rows had non-empty slugs and HTTPS official URLs. There are 13 repeated-slug/name groups (15 extra rows beyond the distinct 932 slugs/names); these are different domains in several cases and need product-level review before deciding whether to merge or expose separately.
6. Discovery run history shows 67 completed, 6 partial and 1 stale `running` row. The stale row began on 2026-12-04 with zero candidates and no finish time; it is left untouched pending a separate cleanup decision. The latest discovery run (2026-12-29) completed and inserted 30 records; the latest verification run (2026-12-28) completed and published 7 tools.
7. Automated rows are only admitted to the directory when they have a name, slug, official URL and valid HTTPS URL. This is a useful minimum guard, but it does not by itself establish hands-on product testing.
8. Supabase query errors preserve the generated fallback list and stop loading; a failed query therefore needs to be visible in operational diagnostics rather than mistaken for a fully fresh live catalog.

## Phase 0 implementation boundaries

- Preserve current routes, IDs, tool profiles, categories, SEO metadata and existing discovery/verification functions.
- Do not create a second catalog, discovery engine, SEO engine or verification pipeline.
- Do not delete catalog records or database rows as part of automated cleanup.
- Treat domain-level duplicates as review findings first; never silently discard a potentially distinct product without evidence.
- Keep the live `main` branch and production deployment untouched.

## Acceptance checks

- One documented normalization policy is used consistently for domain identity and duplicate review.
- Catalog validation reports duplicate IDs, slugs, normalized names and normalized website identities with affected records; shared hostnames are warnings, not automatic duplicates.
- Existing 1,000-entry invariant is retained unless a separate audited decision changes it.
- Existing routes and tool profiles remain intact.
- TypeScript build, catalog validation and ESLint must pass before proposing a merge; the build workflow now includes `npm run lint`.
- Any database cleanup is separately reviewed and backed up before mutation.

## Phase 0 implementation update

- Added shared `normalizeToolName` and `normalizeToolWebsiteIdentity` helpers in `src/data/tools.ts`.
- Curated and automated catalog entries now deduplicate by normalized name, slug and normalized website identity (hostname plus pathname, ignoring `www.` and trailing slashes).
- Same-host different-path products remain eligible; domain-only filtering is intentionally avoided.
- Updated `scripts/validate-catalog.mjs` to report duplicate IDs, slugs, normalized names, normalized website identities, invalid/non-HTTPS URLs and shared-domain review warnings while retaining the 1,000 unique-name invariant.
- The first runtime build exposed one TypeScript `noUnusedLocals` error; the obsolete declaration was removed. Both Catalog Validation and Build Anjal AI passed on commit `26f5e945`. The later duplicate-website-identity check initially treated partner redirects as hard failures; these are now warnings for manual review.

## Current validation status

- The working branch is `feature/all-plus-roadmap-phase0`; draft PR #115 targets `main`. The PR is unmerged and the base branch remains unchanged.
- Latest reviewed branch head: `104af9d45d5db24ba542ab487473d05446e147b5`.
- On that head, GitHub Actions passed: AI Tool Autopilot Function Check, Catalog Validation, and Build Anjal AI (including `npm run lint` and `npm run build`).
- Vercel Preview checks reported success. This is a preview check only; no production deployment was requested or performed.
- No Supabase schema migration was applied, no Edge Function was deployed, and no live rows or secrets were changed.

## Discovery identity fix — prepared, not deployed

- Confirmed the ingestion bottleneck: the original table constraint and both discovery upserts used hostname-only identity.
- Updated the discovery Edge Function on this branch to populate `normalized_url` and use it as the upsert conflict target for both RSS and GitHub candidates. Canonicalization removes `www.`, query strings, fragments and trailing slashes while retaining product paths.
- Read-only duplicate preflight against the current 947-row table found no collisions under the proposed canonical URL expression, so the unique URL index is currently feasible.
- Added a proposed additive SQL script under `docs/database/ai-tool-discoveries-product-url-uniqueness.sql`. It backfills the new identity, replaces hostname uniqueness with URL uniqueness, and leaves the old hostname column available for grouping.
- The SQL is deliberately documented as a proposal rather than a numbered migration because the Supabase CLI migration-generation command is not available through the connected tools in this session. It must be moved into a timestamped migration generated with `supabase migration new`, then tested on a Supabase development branch before any production application.
- The Supabase development branch estimate was $0.01344/hour. The user declined the paid branch; no branch was created. Continue only with free, read-only or GitHub-side work until a no-cost safe migration test path is available.
- Edge Function deployment must happen only after the schema migration is applied. No migration was applied, no Edge Function was deployed, and no live rows were changed.

## Read-only Supabase advisor snapshot

- Security advisor reported 14 tables with RLS enabled and no policies. This is restrictive by default, but intended access paths (service-role Edge Functions versus client access) must be checked table-by-table before adding any policy.
- Security advisor also flagged `pg_net` installed in the `public` schema; defer any extension move until its dependencies are audited.
- Performance advisor listed five currently unused indexes. Do not remove them based only on this snapshot; confirm workload and query patterns first.
- These are review findings only. No database changes were made.


## All-Plus feature 1 — AI Tool Doctor (first implementation slice)

- Added a public `/doctor` transparency page that reuses the existing verified discovery pipeline and public directory data; no second verification engine or database table was created.
- Exposes recorded homepage evidence, evidence-check timestamp, extracted capabilities, and automated publication decision for published discovery records.
- Clearly distinguishes records with automated evidence from curated listings that are link-only; link-only entries are not presented as verified.
- Explains the boundary of the evidence score: it is not a security audit, malware scan, uptime guarantee, pricing verification or hands-on product test.
- Added evidence metadata mapping to the existing directory hook and navigation entry points.
- This is the transparency/dashboard slice of AI Tool Doctor. On-demand URL diagnosis and deeper security checks remain out of scope until a safe public checking endpoint and abuse controls are implemented.


## All-Plus feature 2 — Smart AI Comparison Engine (v1)

- Added a public `/compare` route and navigation/footer entry.
- Users can compare up to three directory tools, add/remove selections, and share the selection through the URL query string.
- Comparison uses existing directory fields only: category, description, pricing status, platforms, listed capabilities, tags, user rating, recorded verification evidence, evidence check date, and evidence completeness score where present.
- Missing pricing, features, ratings or evidence are explicitly marked as not verified/not recorded; no synthetic score or winner recommendation is fabricated.
- Added compare entry points to tool cards and tool detail pages. No new database schema or duplicate ranking engine was introduced.
- Current v1 is a transparent metadata comparison. Feature parity, live pricing synchronization, weighted recommendations and AI-generated verdicts remain future work after reliable structured data coverage improves.


## All-Plus feature 3 — AI Alternatives Finder (v1)

- Added a public `/alternatives/:slug` route for finding alternatives to a selected directory listing.
- Added a shared matching helper based on overlapping categories, recorded features, tags, non-generic platforms, and known pricing labels.
- Each candidate shows explicit match reasons; generic Web platform matches are excluded to avoid false relevance.
- Alternative cards link to the tool profile and directly into the existing comparison engine.
- Empty results explain when directory metadata is insufficient rather than fabricating recommendations.
- This is metadata-based relevance, not a hands-on benchmark or claim of feature parity. Accuracy will improve as verified structured product data grows.


## All-Plus feature 4 — Smart AI Finder (enhancement)

- Audited the existing `/finder` route and upgraded it instead of creating a duplicate finder page.
- Replaced the misleading skill-level heuristic with an evidence filter (Evidence checked / Link-only), since the catalog does not contain reliable user-skill requirements.
- Expanded budget filters to Free/Freemium, Paid, and Pricing not verified, using only recorded pricing labels.
- Added explainable match hints based on tool name, category, recorded capabilities, tags or description; no unsupported relevance claims are added.
- Search query and filters remain shareable in URL parameters.


## All-Plus feature 5 — Daily AI Radar (v1)

- Added a public `/radar` route and navigation/footer entry for recent directory additions.
- Exposes 7-day, 30-day and all-dated-listings views sorted by the actual `published_at` timestamp.
- Extended the existing directory data mapping to expose `publishedAt`; the existing published discovery query already orders by this timestamp.
- Shows evidence-check presence alongside each listing and distinguishes directory publication date from vendor product launch date.
- Undated entries are excluded rather than assigned fabricated dates. The page does not claim guaranteed daily ingestion or new product launches.


## All-Plus feature 6 — Trust & Evidence Score (v1)

- Added a public `/trust` methodology and listing page with search and scored/unscored filters.
- Exposes the actual six-part score used by the existing verifier: HTTPS official URL (20), reachable homepage (25), homepage description length >=80 characters (10), AI relevance signals (25), product identity match (10), and discovery source evidence (10).
- Maps the recorded verifier booleans into a per-listing breakdown; does not invent a score when evidence is absent.
- Clearly labels this as evidence completeness, not product quality, user rating, hands-on testing, security/privacy certification or endorsement.
- Added trust evidence navigation and tool-detail entry point; no duplicate scoring engine or new database table.


## All-Plus feature 7 — User Reviews & Personalization (code staged; backend approval required)

- Added Google OAuth sign-in context using the existing Supabase client; no secrets or service-role keys are exposed in the browser.
- Added account page with private saved tools, preferred categories and recommendations based on those preferences.
- Added one-review-per-user-per-tool submission UX. Reviews remain pending until moderation; only approved reviews are public.
- Added `supabase/proposals/user_reviews_personalization.sql` with owner-scoped RLS policies, column-level grants, unique review constraint, favorites and preference tables.
- The SQL is a proposal only and has not been applied to production. Google OAuth provider and redirect allowlist must be enabled in Supabase; the database migration requires explicit approval before it is generated/applied.

## All-Plus feature 6 — User Reviews & Personalization (v1 readiness)

- Existing implementation includes Google-authenticated one-review-per-user-per-tool submissions, pending moderation, public approved reviews, private saved tools, and category-based recommendations.
- `supabase/proposals/user_reviews_personalization.sql` creates the three tables with RLS, owner-only favorites/preferences, reviewer identity column restrictions, and moderation-safe review policies. This remains a proposal and is not applied to production.
- `tests/sql/run-user-reviews-personalization.sh` verifies RLS isolation, one-review uniqueness, pending moderation, and approved public visibility; the SQL workflow runs this test against disposable PostgreSQL.
- Improved client resilience: preference loading now clears state safely on failure and always ends its loading state; review loading now distinguishes missing migration from temporary service errors and syncs the Google profile display name when the account becomes available.
- Remaining activation gate: explicit approval to apply the reviews/personalization schema to the live Supabase project. No production schema change was made for this feature.
