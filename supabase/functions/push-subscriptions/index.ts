import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isAllowedPushEndpoint, trustedClientIp } from "../_shared/push-security.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://anjal-ai-directory.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const encoder = new TextEncoder();

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function validToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const length = Number(req.headers.get("content-length") || 0);
  if (length > 16_384) return json({ error: "Request too large" }, 413);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Push service is not configured" }, 503);

  try {
    if (!req.body) return json({ error: "Request body required" }, 400);
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 16_384) {
        await reader.cancel();
        return json({ error: "Request too large" }, 413);
      }
      chunks.push(value);
    }
    const raw = new TextDecoder().decode(
      chunks.reduce((buffer, chunk) => {
        const next = new Uint8Array(buffer.length + chunk.length);
        next.set(buffer); next.set(chunk, buffer.length); return next;
      }, new Uint8Array()),
    );
    const body = JSON.parse(raw);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const action = body?.action;
    if (!["config", "status", "subscribe", "unsubscribe"].includes(action)) {
      return json({ error: "Unknown action" }, 400);
    }
    const clientIp = trustedClientIp(req.headers);
    if (!clientIp) return json({ error: "Unable to establish a trusted client address" }, 503);
    const rateKey = await sha256(clientIp);
    const { data: allowed, error: rateError } = await admin.rpc("consume_push_subscription_rate_limit", {
      p_key_hash: rateKey, p_action: action,
    });
    if (rateError) throw rateError;
    if (allowed !== true) return json({ error: "Too many requests. Please wait and try again." }, 429);

    if (action === "config") {
      const { data, error } = await admin.rpc("get_push_runtime_config");
      if (error || !data?.vapid_public_key) return json({ error: "Push notifications are not configured" }, 503);
      return json({ vapidPublicKey: data.vapid_public_key });
    }
    const requestedEndpoint = action === "subscribe"
      ? body.subscription?.endpoint
      : body.endpoint;
    if (!isAllowedPushEndpoint(requestedEndpoint) ||
        (action === "subscribe" && body.endpoint && body.endpoint !== requestedEndpoint)) {
      return json({ error: "Invalid endpoint" }, 400);
    }

    if (action === "subscribe") {
      const sub = body.subscription;
      if (!sub?.keys || typeof sub.keys.p256dh !== "string" || sub.keys.p256dh.length < 80 ||
          sub.keys.p256dh.length > 100 || !/^[A-Za-z0-9_-]+$/.test(sub.keys.p256dh) ||
          typeof sub.keys.auth !== "string" || sub.keys.auth.length < 20 ||
          sub.keys.auth.length > 30 || !/^[A-Za-z0-9_-]+$/.test(sub.keys.auth) ||
          !validToken(body.managementToken)) {
        return json({ error: "Invalid push subscription" }, 400);
      }
      const timezone = typeof body.timezone === "string" && body.timezone.length <= 80
        ? body.timezone : "Asia/Kolkata";
      const tokenHash = await sha256(body.managementToken);
      // Never replace an existing endpoint's management token without proving
      // possession of its current token. A blind upsert would let anyone who
      // learns an endpoint take over its unsubscribe/status capability.
      const { error } = await admin.from("push_subscriptions").insert({
        endpoint: sub.endpoint, subscription: sub, timezone, enabled: true,
        management_token_hash: tokenHash, updated_at: new Date().toISOString(),
      });
      if (error?.code === "23505") {
        return json({ error: "This push endpoint is already registered. Verify or remove its existing subscription first." }, 409);
      }
      if (error) throw error;
      return json({ ok: true });
    }

    if (!validToken(body.managementToken)) return json({ error: "Subscription authorization failed" }, 403);
    const tokenHash = await sha256(body.managementToken);
    const { data, error } = await admin.from("push_subscriptions")
      .select("management_token_hash")
      .eq("endpoint", body.endpoint)
      .eq("enabled", true)
      .maybeSingle();
    if (error) throw error;
    if (!data?.management_token_hash || !constantTimeEqual(data.management_token_hash, tokenHash)) {
      return json({ error: "Subscription authorization failed" }, 403);
    }
    if (action === "status") return json({ subscribed: true });
    const { error: deleteError } = await admin.from("push_subscriptions")
      .delete().eq("endpoint", body.endpoint).eq("management_token_hash", tokenHash);
    if (deleteError) throw deleteError;
    return json({ ok: true });
  } catch (error) {
    console.error("push-subscriptions error", error);
    return json({ error: "Could not update notification subscription" }, 500);
  }
});
