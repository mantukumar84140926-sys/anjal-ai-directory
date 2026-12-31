import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { constantTimeEqual, isAllowedPushEndpoint } from "../_shared/push-security.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Push sender is not configured" }, 503);

  try {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: secrets, error: secretError } = await admin.rpc("get_push_runtime_config");
    if (secretError) throw secretError;
    const expected = secrets?.push_cron_secret;
    const auth = req.headers.get("authorization");
    if (!expected || !auth || !constantTimeEqual(auth, `Bearer ${expected}`)) return json({ error: "Unauthorized" }, 401);

    const publicKey = secrets?.vapid_public_key;
    const privateKey = secrets?.vapid_private_key;
    const subject = secrets?.vapid_subject || "mailto:hello@anjal.ai";
    if (!publicKey || !privateKey) return json({ error: "VAPID keys are missing" }, 503);
    webpush.setVapidDetails(subject, publicKey, privateKey);
    const { data: subscriptions, error } = await admin
      .from("push_subscriptions").select("id, subscription").eq("enabled", true).limit(5000);
    if (error) throw error;

    const payload = JSON.stringify({
      title: "Anjal AI — Aaj ki AI discovery ✨",
      body: "Naya AI tool, ready-to-use prompt aur creator trick explore karein.",
      url: "/daily",
    });
    let sent = 0;
    let expired = 0;
    for (const row of subscriptions || []) {
      if (!isAllowedPushEndpoint(row.subscription?.endpoint)) {
        await admin.from("push_subscriptions").delete().eq("id", row.id);
        continue;
      }
      try {
        await webpush.sendNotification(row.subscription, payload);
        sent++;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", row.id);
          expired++;
        } else {
          console.error("Push delivery failed", statusCode || "unknown");
        }
      }
    }
    return json({ ok: true, sent, expired, total: subscriptions?.length || 0 });
  } catch (error) {
    console.error("send-daily-push error", error);
    return json({ error: "Daily notification delivery failed" }, 500);
  }
});
