# AI Video Trend Studio — secure trend intake

This Edge Function stores researched trend candidates as **draft-only** packs. It does not publish content, generate media, fetch candidate URLs, or spend money.

## Required Edge Function secrets

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VIDEO_TREND_CRON_SECRET` — a long random secret, configured privately in Supabase Edge Function secrets.

Never commit these values or place them in browser code.

## Request

Send an authenticated POST request to the deployed function with:

```http
Content-Type: application/json
x-video-trend-secret: <private secret>
```

Body:

```json
{
  "candidates": [
    {
      "title": "Original trend concept",
      "summary": "A researched summary with enough detail to explain the trend and why it may be useful to creators.",
      "source_url": "https://example.com/public-trend-source",
      "locale": "en"
    }
  ]
}
```

The example URL is illustrative only; use a real, reviewed public source.

## Guardrails

- Maximum 20 candidates per request.
- Only public HTTPS source URLs are accepted; the function does not fetch them.
- SHA-256 content hash and unique slug prevent duplicate draft packs.
- New records are always saved as `draft`; localization is also `draft`.
- No reference video/audio generation, translation automation, license approval, or public publishing is performed here.
- The service-role key is used only server-side. Public users cannot invoke this endpoint without the private secret.
- A separate reviewed worker is required for trend research, prompt generation, asset ingestion, license verification and publication.

## Deployment authentication mode
Deploy this function with Supabase Edge Function JWT verification disabled at the gateway (CLI: `supabase functions deploy video-trend-intake --no-verify-jwt`). The function itself verifies the private `x-video-trend-secret` header using constant-time comparison. Do not expose or place the service-role key in the caller or GitHub Actions workflow.
