import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { constantTimeEqual } from "../_shared/push-security.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://anjal-ai-directory.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-video-trend-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Candidate = { title?: unknown; summary?: unknown; source_url?: unknown; locale?: unknown };
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72);

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeSource(value: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (url.hostname === "localhost" || url.hostname.endsWith(".local") || /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const supplied = req.headers.get("x-video-trend-secret") || "";
  const expected = Deno.env.get("VIDEO_TREND_CRON_SECRET") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supplied || !expected || !supabaseUrl || !serviceKey) return json({ error: "Unauthorized or server configuration unavailable" }, 401);
  if (!constantTimeEqual(supplied, expected)) return json({ error: "Unauthorized" }, 401);

  let payload: { candidates?: Candidate[] };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Valid JSON body required" }, 400);
  }
  if (!Array.isArray(payload.candidates) || payload.candidates.length < 1 || payload.candidates.length > 20) {
    return json({ error: "Provide between 1 and 20 trend candidates" }, 400);
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const accepted: string[] = [];
  const rejected: Array<{ index: number; reason: string }> = [];
  let duplicates = 0;

  for (const [index, candidate] of payload.candidates.entries()) {
    const title = text(candidate?.title, 140);
    const summary = text(candidate?.summary, 1200);
    const sourceUrl = safeSource(text(candidate?.source_url, 2048));
    if (title.length < 8 || summary.length < 40) {
      rejected.push({ index, reason: "Title or summary is too short" });
      continue;
    }
    if (!sourceUrl) {
      rejected.push({ index, reason: "A valid public HTTPS source_url is required" });
      continue;
    }

    const contentHash = await digest(title.toLowerCase() + "\n" + summary.toLowerCase());
    const baseSlug = slugify(title);
    if (!baseSlug) {
      rejected.push({ index, reason: "Title cannot be converted to a safe slug" });
      continue;
    }

    const { data: existing, error: lookupError } = await db
      .from("video_trend_packs").select("id, slug").eq("content_hash", contentHash).maybeSingle();
    if (lookupError) return json({ error: "Database lookup failed", detail: lookupError.message }, 500);
    if (existing) {
      duplicates++;
      continue;
    }

    const slug = baseSlug + "-" + contentHash.slice(0, 8);
    const { data: inserted, error: insertError } = await db.from("video_trend_packs")
      .insert({
        slug,
        source_url: sourceUrl,
        trend_summary: summary,
        content_hash: contentHash,
        status: "draft",
        license_review_status: "pending",
      }).select("id").single();
    if (insertError) {
      if (insertError.code === "23505") {
        duplicates++;
        continue;
      }
      return json({ error: "Could not store trend candidate", detail: insertError.message }, 500);
    }

    const locale = text(candidate?.locale, 12) || "en";
    const normalizedLocale = /^[a-z]{2}(-[A-Z]{2})?$/.test(locale) ? locale : "en";
    const { error: localizationError } = await db.from("video_trend_pack_localizations").insert({
      pack_id: inserted.id,
      locale: normalizedLocale,
      title,
      summary,
      translation_status: "draft",
    });
    if (localizationError) {
      await db.from("video_trend_packs").delete().eq("id", inserted.id);
      return json({ error: "Could not store initial localization", detail: localizationError.message }, 500);
    }
    accepted.push(inserted.id);
  }

  return json({
    accepted: accepted.length,
    duplicate_count: duplicates,
    rejected,
    pack_ids: accepted,
    status: "draft_only",
    note: "Trend candidates are stored for review; this endpoint does not generate media, verify licenses, or publish content.",
  }, 202);
});
