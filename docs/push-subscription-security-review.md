# Push subscription security change

- Browser creates a 256-bit random management token for each new subscription and stores it locally under a SHA-256-derived endpoint key.
- Database stores only SHA-256(token) in `push_subscriptions.management_token_hash`.
- `status` and `unsubscribe` require the token; deletion matches both endpoint and token hash.
- Edge Function caps request body size, validates HTTPS endpoint and key lengths, and rate-limits actions by a hashed client IP using a service-role-only RPC.
- Existing subscriptions created before this change have no management token. The updated UI intentionally refuses remote unsubscribe for those legacy subscriptions; users must remove the old browser subscription in site settings and subscribe again. This avoids silently retaining the endpoint-only authorization weakness.

## Rollout requirements

1. Apply the migration before deploying the updated Edge Function.
2. Deploy the updated Edge Function and client together (or deploy the function first; it remains compatible with current subscribe requests only after the client update, so use a coordinated release).
3. Verify subscribe, status, authorized unsubscribe, unauthorized unsubscribe, oversized body, and rate-limit behavior on a preview/test subscription.
4. Do not delete existing subscription rows in bulk; stale legacy rows can be cleaned only after confirming delivery behavior.
