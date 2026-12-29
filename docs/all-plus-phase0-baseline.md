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

1. Deduplication rules are not identical across data sources. The runtime merge compares automated entries by hostname (ignoring `www.`) and slug, while curated normalization currently compares hostname plus pathname and normalized name. This can allow two curated URLs on the same domain to survive even though an automated entry on that domain would be suppressed.
2. `scripts/validate-catalog.mjs` collects normalized website URLs but does not currently report duplicate website values. It checks duplicate IDs, slugs and names, and enforces the existing 1,000-name catalog invariant.
3. The catalog validator extracts fields independently with regular expressions and then aligns them by array index. This is a fragile source parser; changes to catalog formatting or optional fields could make validation inaccurate.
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

## Current status

This file records the code audit and the safe Phase 0 scope. No database rows, secrets, production settings or deployment targets have been changed.
