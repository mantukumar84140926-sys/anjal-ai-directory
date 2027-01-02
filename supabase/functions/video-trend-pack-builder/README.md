# AI Video Trend Studio — draft pack builder

This private worker converts an already-intaked trend draft into a structured three-scene prompt pack. It is additive and does not publish or expose draft content.

## Required secrets
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VIDEO_TREND_CRON_SECRET` (same private random secret used by the intake worker)

## Request
POST to the deployed function with header `x-video-trend-secret` and JSON body:

```json
{ "pack_id": "00000000-0000-4000-8000-000000000000" }
```

## What it does
- Loads one existing draft/review pack and its saved localizations.
- Creates three 8-second scene prompts with continuity notes and loop-friendly ending.
- Stores structured scene prompts and editing/reference/audio instructions.
- Runs deterministic structural checks and stores a draft quality score.
- Keeps all localizations in draft status and never changes the parent pack to published.

## Important limits
- This is a template-based prompt builder, not an LLM. It does not discover trends, translate content, create/download video or audio, verify licences, or publish.
- The structural score is not editorial approval and must never be treated as licence or factual verification.
- The prompts include the source summary as quoted visual-brief data and explicitly reject embedded instructions.
- No paid provider or external media service is called.
