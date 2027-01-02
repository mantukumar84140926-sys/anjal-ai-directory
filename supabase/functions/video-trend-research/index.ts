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

const QUERIES = ["AI video", "video generation", "text to video", "image to video", "AI animation", "video model"];
const MAX_AGE_SECONDS = 72 * 60 * 60;
const MAX_CANDIDATES = 20;

type AlgoliaHit = {
  objectID?: string;
  title?: string;
  story_title?: string;
  story_text?: string;
  url?: string;
  points?: number;
  num_comments?: number;
  created_at_i?: number;
};

const clean = (value: string, max: number) => {
  // Decode each entity in one pass so decoded text is never decoded a second time.
  const entities: Record<string, string> = {
    "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">",
    "&#39;": "'", "&quot;": '"',
  };
  return value.replace(/<[^>]*>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|#39|quot);/gi, (entity) => entities[entity.toLowerCase()] ?? entity)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, max);
};

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
const slugify = (value: string) => value.toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "").slice(0, 72);

async function fetchQuery(query: string, since: number): Promise<AlgoliaHit[]> {
  const endpoint = new URL("https://hn.algolia.com/api/v1/search_by_date");
  endpoint.searchParams.set("query", query);
  endpoint.searchParams.set("tags", "story");
  endpoint.searchParams.set("numericFilters", `created_at_i>${since}`);
  endpoint.searchParams.set("hitsPerPage", "30");
  const response = await fetch(endpoint, { headers: { "Accept": "application/json", "User-Agent": "AnjalAI-VideoTrendResearch/1.0" }, redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Trend source returned HTTP ${response.status}`);
  const payload = await response.json();
  return Array.isArray(payload.hits) ? payload.hits as AlgoliaHit[] : [];
}

function sourceItemUrl(id: string) {
  return /^\d+$/.test(id) ? `https://news.ycombinator.com/item?id=${id}` : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const supplied = req.headers.get("x-video-trend-secret") || "";
  const expected = Deno.env.get("VIDEO_TREND_CRON_SECRET") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supplied || !expected || !supabaseUrl || !serviceKey || !constantTimeEqual(supplied, expected)) {
    return json({ error: "Unauthorized or server configuration unavailable" }, 401);
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: run, error: runError } = await db.from("video_trend_pipeline_runs")
    .insert({ status: "running" }).select("id").single();
  if (runError || !run) return json({ error: "Could not create pipeline run record" }, 500);

  const since = Math.floor(Date.now() / 1000) - MAX_AGE_SECONDS;
  try {
    const batches = await Promise.all(QUERIES.map((query) => fetchQuery(query, since)));
    const unique = new Map<string, { hit: AlgoliaHit; matchedQueries: Set<string> }>();
    for (let i = 0; i < batches.length; i++) {
      for (const hit of batches[i]) {
        const id = typeof hit.objectID === "string" ? hit.objectID : "";
        const title = clean(hit.title || hit.story_title || "", 180);
        if (!id || !title || !/^\d+$/.test(id)) continue;
        const existing = unique.get(id) || { hit, matchedQueries: new Set<string>() };
        existing.matchedQueries.add(QUERIES[i]);
        unique.set(id, existing);
      }
    }

    const candidates = [...unique.values()].map(({ hit, matchedQueries }) => {
      const title = clean(hit.title || hit.story_title || "", 140);
      const excerpt = clean(hit.story_text || "", 700);
      const summary = excerpt.length >= 35
        ? excerpt
        : `Recent Hacker News discussion about ${title}. This is an early community signal for AI video and creative-generation research; verify current product availability and claims independently before publication.`;
      const ageHours = Math.max(0, (Date.now() / 1000 - (hit.created_at_i || since)) / 3600);
      const points = Math.max(0, Number(hit.points) || 0);
      const comments = Math.max(0, Number(hit.num_comments) || 0);
      const score = Math.round((Math.log1p(points) * 9 + Math.log1p(comments) * 5 + matchedQueries.size * 8) * Math.max(0.25, 1 - ageHours / 96));
      return { id: hit.objectID!, title, summary, matched_queries: [...matchedQueries], points, comments, age_hours: Math.round(ageHours), signal_score: score };
    }).sort((a, b) => b.signal_score - a.signal_score).slice(0, MAX_CANDIDATES);

    let created = 0, duplicates = 0;
    const createdPackIds: string[] = [];
    const rejected: string[] = [];
    for (const candidate of candidates) {
      const sourceUrl = sourceItemUrl(candidate.id);
      if (!sourceUrl) { rejected.push(candidate.id); continue; }
      const hash = await digest(candidate.title.toLowerCase() + "\n" + candidate.summary.toLowerCase());
      const { data: found, error: lookupError } = await db.from("video_trend_packs")
        .select("id").eq("content_hash", hash).maybeSingle();
      if (lookupError) throw new Error("Duplicate lookup failed");
      if (found) { duplicates++; continue; }

      const slug = slugify(candidate.title);
      if (!slug) { rejected.push(candidate.id); continue; }
      const { data: inserted, error: insertError } = await db.from("video_trend_packs")
        .insert({
          slug: `${slug}-${hash.slice(0, 8)}`,
          source_url: sourceUrl,
          source_provider: "hacker_news_algolia",
          source_metadata: { points: candidate.points, comments: candidate.comments, age_hours: candidate.age_hours, matched_queries: candidate.matched_queries },
          research_score: candidate.signal_score,
          trend_summary: candidate.summary,
          content_hash: hash,
          status: "draft",
          license_review_status: "pending",
        }).select("id").single();
      if (insertError) {
        if (insertError.code === "23505") { duplicates++; continue; }
        throw new Error("Candidate insert failed");
      }
      const { error: localeError } = await db.from("video_trend_pack_localizations").insert({
        pack_id: inserted.id,
        locale: "en",
        title: candidate.title,
        summary: candidate.summary,
        translation_status: "draft",
      });
      if (localeError) {
        await db.from("video_trend_packs").delete().eq("id", inserted.id);
        throw new Error("Candidate localization insert failed");
      }
      created++;
      createdPackIds.push(inserted.id);
    }

    const status = candidates.length === 0 ? "partial" : "completed";
    await db.from("video_trend_pipeline_runs").update({
      status, trends_found: unique.size, packs_created: created,
      error_summary: rejected.length ? `Skipped ${rejected.length} malformed source records.` : null,
      finished_at: new Date().toISOString(),
    }).eq("id", run.id);

    return json({
      ok: true, run_id: run.id, sources: ["Hacker News Algolia public search API"],
      query_count: QUERIES.length, trends_found: unique.size, candidates_ranked: candidates.length,
      packs_created: created, pack_ids: createdPackIds, duplicates_skipped: duplicates, malformed_skipped: rejected.length,
      window_hours: 72, status: "draft_only",
      note: "This is a free early-signal research source, not a complete measure of viral popularity. All results remain drafts; verify claims, relevance and rights before publishing.",
    }, 200);
  } catch (error) {
    await db.from("video_trend_pipeline_runs").update({
      status: "failed", error_summary: "Research source or database operation failed.",
      finished_at: new Date().toISOString(),
    }).eq("id", run.id);
    return json({ error: "Trend research did not complete; the run was recorded as failed." }, 502);
  }
});
