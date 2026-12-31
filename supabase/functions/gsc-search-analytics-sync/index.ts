import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { constantTimeEqual } from "../_shared/push-security.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "POST required" }, 405);

  try {
    const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
    const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
    const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
    const siteUrl = Deno.env.get("GOOGLE_SEARCH_CONSOLE_SITE_URL");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    const suppliedSecret = req.headers.get("x-autopilot-secret");
    if (!suppliedSecret || !supabaseUrl || !serviceKey) {
      return json({ ok: false, stage: "authentication", error: "Unauthorized" }, 401);
    }
    const configResponse = await fetch(
      supabaseUrl + "/rest/v1/ai_tool_autopilot_config?id=eq.1&select=secret_hash",
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } },
    );
    if (!configResponse.ok) return json({ ok: false, stage: "authentication", error: "Auth configuration unavailable" }, 503);
    const configRows = await configResponse.json();
    const expectedHash = Array.isArray(configRows) ? configRows[0]?.secret_hash : null;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(suppliedSecret));
    const suppliedHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (!expectedHash || !constantTimeEqual(suppliedHash, expectedHash)) {
      return json({ ok: false, stage: "authentication", error: "Unauthorized" }, 401);
    }

    const missing = [
      ["GOOGLE_CLIENT_ID", clientId],
      ["GOOGLE_CLIENT_SECRET", clientSecret],
      ["GOOGLE_REFRESH_TOKEN", refreshToken],
      ["GOOGLE_SEARCH_CONSOLE_SITE_URL", siteUrl],
      ["SUPABASE_URL", supabaseUrl],
      ["SUPABASE_SERVICE_ROLE_KEY", serviceKey],
    ].filter(([, value]) => !value).map(([name]) => name);

    if (missing.length) return json({ ok: false, stage: "configuration", missing });

    const configuredSite = siteUrl!;
    if (configuredSite !== "https://anjal-ai-directory.vercel.app/") {
      return json({ ok: false, stage: "safety_check", error: "Configured property is not the Anjal AI Directory property." }, 400);
    }

    let body: { startDate?: string; endDate?: string } = {};
    try { body = await req.json(); } catch { /* use safe defaults */ }

    const end = new Date();
    end.setUTCDate(end.getUTCDate() - 3);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 27);
    const startDate = body.startDate ?? isoDate(start);
    const endDate = body.endDate ?? isoDate(end);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
      return json({ ok: false, stage: "date_validation", error: "Use valid YYYY-MM-DD dates with startDate <= endDate." }, 400);
    }
    const span = (Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000;
    if (!Number.isFinite(span) || span > 89) {
      return json({ ok: false, stage: "date_validation", error: "Maximum date range is 90 days." }, 400);
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        refresh_token: refreshToken!,
        grant_type: "refresh_token",
      }),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      return json({ ok: false, stage: "oauth_refresh", http_status: tokenResponse.status, error: tokenData.error ?? "token_refresh_failed" }, 502);
    }

    const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(configuredSite) + "/searchAnalytics/query";
    const allRows: Record<string, unknown>[] = [];
    let startRow = 0;
    const rowLimit = 25000;
    let pagesFetched = 0;

    while (pagesFetched < 5) {
      const gscResponse = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + tokenData.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions: ["date", "page", "query"],
          rowLimit,
          startRow,
          dataState: "final",
        }),
      });
      const gscData = await gscResponse.json();
      if (!gscResponse.ok) {
        return json({ ok: false, stage: "search_analytics", http_status: gscResponse.status, error: gscData.error?.message ?? "Search Analytics request failed" }, 502);
      }
      const rows = Array.isArray(gscData.rows) ? gscData.rows : [];
      for (const row of rows) {
        const keys = row.keys ?? [];
        if (keys.length < 3) continue;
        allRows.push({
          data_date: keys[0],
          page_url: keys[1],
          search_query: keys[2],
          clicks: Math.round(row.clicks ?? 0),
          impressions: Math.round(row.impressions ?? 0),
          ctr: row.ctr ?? 0,
          position: row.position ?? 0,
          collected_at: new Date().toISOString(),
        });
      }
      pagesFetched++;
      if (rows.length < rowLimit) break;
      startRow += rowLimit;
    }

    let saved = 0;
    for (let i = 0; i < allRows.length; i += 500) {
      const batch = allRows.slice(i, i + 500);
      const saveResponse = await fetch(
        supabaseUrl! + "/rest/v1/gsc_search_analytics_daily?on_conflict=data_date,page_url,search_query",
        {
          method: "POST",
          headers: {
            "apikey": serviceKey!,
            "Authorization": "Bearer " + serviceKey!,
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
          },
          body: JSON.stringify(batch),
        },
      );
      if (!saveResponse.ok) {
        const errorText = await saveResponse.text();
        return json({ ok: false, stage: "database_upsert", http_status: saveResponse.status, error: errorText.slice(0, 500), rows_received: allRows.length, rows_saved_before_error: saved }, 502);
      }
      saved += batch.length;
    }

    return json({
      ok: true,
      stage: "completed",
      property: configuredSite,
      startDate,
      endDate,
      dimensions: ["date", "page", "query"],
      rows_received: allRows.length,
      rows_saved: saved,
      pages_fetched: pagesFetched,
      note: "Read-only Search Console analytics collection. No website content or SEO settings were changed.",
    });
  } catch (error) {
    return json({ ok: false, stage: "unexpected_error", error: String(error).slice(0, 500) }, 500);
  }
});