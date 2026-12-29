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
3. The previous catalog validator did not report duplicate website values and extracted fields independently before aligning them by array index.
4. Automated rows are only admitted to the directory when they have a name, slug, official URL and valid HTTPS URL. This is a useful minimum guard, but it does not by itself establish hands-on product testing.
5. Supabase query errors preserve the generated fallback list and stop loading; a failed query therefore needs to be visible in operational diagnostics rather than mistaken for a fully fresh live catalog.

## Phase 0 implementation boundaries

- Preserve current routes, IDs, tool profiles, categories, SEO metadata and existing discovery/verification functions.
- Do not create a second catalog, discovery engine, SEO engine or verification pipeline.
- Do not delete catalog records or database rows as part of automated cleanup.
- Treat domain-level duplicates as review findings first; never silently discard a potentially distinct product without evidence.
- Keep the live `main` branch and production deployment untouched.

## Acceptance checks

- One documented normalization policy is used consistently for domain identity and duplicate review.
- Catalog validation reports duplicate IDs, slugs, normalized names, and normalized domains with the affected records.
- Existing 1,000-entry invariant is retained unless a separate audited decision changes it.
- Existing routes and tool profiles remain intact.
- Lint, TypeScript build, catalog validation and production build are run before proposing a merge.
- Any database cleanup is separately reviewed and backed up before mutation.

## Phase 0 implementation update

- Added shared `normalizeToolName` and `normalizeToolWebsiteIdentity` helpers in `src/data/tools.ts`.
- Curated and automated catalog entries now deduplicate by normalized name, slug and normalized website identity (hostname plus pathname, ignoring `www.` and trailing slashes).
- Same-host different-path products remain eligible; domain-only filtering is intentionally avoided.
- Updated `scripts/validate-catalog.mjs` to report duplicate IDs, slugs, normalized names, invalid/non-HTTPS URLs and shared-domain review warnings while retaining the 1,000 unique-name invariant.
- Catalog validation passed on the runtime deduplication commits. The build then exposed one TypeScript `noUnusedLocals` error (an obsolete local normalizer left behind after the shared helper was introduced); that unused declaration has been removed in a follow-up commit. The follow-up CI run is pending.

## Current status

Changes remain isolated to the working branch and draft PR. No database rows, secrets, production settings or production deployment targets have been changed. The latest TypeScript build failure has a targeted source fix committed; CI confirmation is still pending.
