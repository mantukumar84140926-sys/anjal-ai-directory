# Push subscription security change

- Browser creates a 256-bit random management token for each new subscription and stores it locally under a SHA-256-derived endpoint key.
- Database stores only SHA-256(token) in `push_subscriptions.management_token_hash`.
- `status` and `unsubscribe` require the token; deletion matches both endpoint and token hash.
- Edge Function caps request body size, allowlists known browser push-service hosts, validates key lengths, and rate-limits actions by a hash of a normalized proxy IP (never the client-controlled left-most `X-Forwarded-For` value) using a service-role-only RPC. Missing/invalid trusted IP metadata fails closed.
- Push delivery revalidates stored endpoints before `webpush.sendNotification` and removes legacy rows with unsupported hosts, preventing stored legacy data from becoming an SSRF target.
- Rate-limit rows older than one day are pruned through an indexed cleanup in the rate-limit RPC.
- Existing subscriptions created before this change have no management token. The updated UI intentionally refuses remote unsubscribe for those legacy subscriptions; users must remove the old browser subscription in site settings and subscribe again. This avoids silently retaining the endpoint-only authorization weakness.

## Rollout requirements

1. Apply the migration before deploying the updated Edge Function.
2. Deploy the updated Edge Function and client together (or deploy the function first; it remains compatible with current subscribe requests only after the client update, so use a coordinated release).
3. Verify subscribe, status, authorized unsubscribe, unauthorized unsubscribe, oversized body, and rate-limit behavior on a preview/test subscription.
4. Do not delete existing subscription rows in bulk; unsupported legacy endpoints are removed only when encountered by the delivery worker. Other stale legacy rows should be cleaned only after confirming delivery behavior.
5. Deno unit tests cover allowed/blocked push hosts, proxy-IP spoofing, and constant-time hash comparison; CI type-checks both affected Edge Functions.
- Subscribe validates the exact endpoint stored in the subscription payload (not a separate caller-supplied URL). Legacy rows without a management token are disabled by the staged migration so users must resubscribe to regain managed alerts.

- Production currently has 3 enabled push subscriptions. Because the management-token column does not yet exist in production, all 3 are legacy rows; the staged migration will disable them. Each browser must remove its old site subscription and opt in again to receive alerts under the new owner-token model.
