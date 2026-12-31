import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://anjal-ai-directory.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

function allowedHttpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid")) return null;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
    if (/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)) return null;
    return url;
  } catch { return null; }
}

function isAllowedPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2048) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password ||
        (url.port && url.port !== "443") || url.pathname.length < 8) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" ||
      host === "updates.push.services.mozilla.com" ||
      host === "web.push.apple.com" ||
      host.endsWith(".notify.windows.com");
  } catch { return false; }
}

function decodeHtml(value: string): string {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function meta(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeHtml(match[1]);
  }
  return "";
}

function buildDirectorySeoTitle(name: string, category: string): string {
  const labels: Record<string, string> = {
    "ai-assistants": "AI assistants",
    "image-generation": "AI image generation",
    "video-generation": "AI video generation",
    "audio-music": "AI audio and music",
    writing: "AI writing",
    coding: "AI coding",
    "developer-tools": "AI developer tools",
    design: "AI design",
    productivity: "AI productivity",
    marketing: "AI marketing",
    research: "AI research",
    education: "AI education",
    business: "AI business",
    presentation: "AI presentation",
    other: "specialized AI tools",
  };
  const label = labels[category] || `AI ${category.replace(/-/g, " ")}`;
  const preferred = `${name} — ${label} | Anjal AI`;
  if (preferred.length >= 30 && preferred.length <= 60) return preferred;
  const alternate = `${name} AI Tool Directory | Anjal AI`;
  if (alternate.length >= 30 && alternate.length <= 60) return alternate;
  const prefix = `${name} ${label} tool directory`;
  return `${prefix.slice(0, 50).trimEnd()} | Anjal AI`;
}

function inferCategory(text: string): string {
  const value = text.toLowerCase();
  if (/image|diffusion|text.to.image/.test(value)) return "image-generation";
  if (/video|avatar video/.test(value)) return "video-generation";
  if (/audio|voice|speech|music/.test(value)) return "audio-music";
  if (/code|coding|developer|programming|ide/.test(value)) return "coding";
  if (/write|writing|content|copywriting/.test(value)) return "writing";
  if (/research|paper|scientific|search engine/.test(value)) return "research";
  if (/education|learning|tutor|study/.test(value)) return "education";
  if (/marketing|seo|sales|advertising/.test(value)) return "marketing";
  if (/productivity|workflow|automation|agent/.test(value)) return "productivity";
  return "ai-assistants";
}
function extractOfficialFeatures(html: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const add = (raw: unknown) => {
    if (typeof raw !== "string") return;
    const value = decodeHtml(raw).replace(/\s+/g, " ").trim();
    const key = value.toLowerCase();
    if (value.length < 15 || value.length > 220 || seen.has(key)) return;
    if (/^(learn more|get started|sign up|contact us|read more|try now|book a demo|home|pricing|about us)\b/i.test(value)) return;
    if (/^(cookie policy|privacy policy|terms of service|all rights reserved)\b/i.test(value)) return;
    seen.add(key);
    found.push(value);
  };

  // Prefer explicit, machine-readable feature lists published by the official site.
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1].replace(/&quot;/g, '"'));
      const visit = (node: any) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) { for (const child of node) visit(child); return; }
        const featureList = node.featureList ?? node.hasFeature;
        if (typeof featureList === "string") add(featureList);
        else if (Array.isArray(featureList)) for (const item of featureList) add(typeof item === "string" ? item : item?.name);
        for (const child of Object.values(node)) if (child && typeof child === "object") visit(child);
      };
      visit(parsed);
    } catch { /* Ignore malformed third-party JSON-LD; HTML evidence is checked below. */ }
    if (found.length >= 8) return found.slice(0, 8);
  }

  const headings = Array.from(html.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi));
  const featureHeading = /feature|capabilit|what (?:you can do|it does|you get)|key benefit|product function|use cases?|why (?:choose|use)|how it works|workflow|what we offer|solutions|services|products|built for|designed for|功能|能力|特性|优势|使用场景|功能介绍/i;
  for (let index = 0; index < headings.length; index++) {
    const heading = decodeHtml(headings[index][1]).toLowerCase();
    if (!featureHeading.test(heading)) continue;
    const level = Number(headings[index][0].match(/^<h([1-4])/i)?.[1] || 2);
    const start = (headings[index].index || 0) + headings[index][0].length;
    const nextSection = headings.slice(index + 1).find(item => Number(item[0].match(/^<h([1-4])/i)?.[1] || 2) <= level);
    const end = nextSection ? (nextSection.index || html.length) : Math.min(html.length, start + 16000);
    const section = html.slice(start, end);
    const listItems = [...section.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)];
    const featureItems = listItems.length ? listItems : [...section.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)];
    for (const match of featureItems) {
      const value = decodeHtml(match[1]);
      // Avoid counting generic navigation/CTA copy as a product capability.
      if (!/\b(generate|create|edit|build|write|transcribe|translate|summari[sz]e|chat|assistant|agent|workflow|automat|search|analy[sz]e|code|prompt|model|image|video|audio|speech|voice|design|integrat|export|collaborat|track|manage|convert|extract|deploy|debug|test|plan|research|learn|teach|support)\b/i.test(value)) continue;
      add(value);
      if (found.length >= 8) return found.slice(0, 8);
    }
  }
  return found.slice(0, 8);
}
function extractMarkdownFeatures(markdown: string): string[] {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const found: string[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < lines.length; index++) {
    const headingMatch = lines[index].match(/^\s*(#{1,4})\s+(.+)$/);
    if (!headingMatch) continue;
    const heading = headingMatch[2].replace(/^\d+[.)]\s*/, "").replace(/[*_~`]/g, "").toLowerCase();
    if (!/feature|capabilit|what .+ is|what is|how (?:does it work|it works)|key benefit|use cases?|workflow|what we offer/.test(heading)) continue;
    const level = headingMatch[1].length;
    for (let cursor = index + 1; cursor < lines.length; cursor++) {
      const nextHeading = lines[cursor].match(/^\s*(#{1,4})\s+/);
      if (nextHeading && nextHeading[1].length <= level) break;
      const bullet = lines[cursor].match(/^\s*[-*+]\s+(.+)$/);
      if (!bullet) continue;
      const value = bullet[1]
        .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/`([^\`]+)`/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/[*_~]/g, "")
        .replace(/\s+/g, " ").trim();
      const key = value.toLowerCase();
      if (value.length < 15 || value.length > 220 || seen.has(key)) continue;
      if (/^(learn more|get started|sign up|contact us|read more|try now|book a demo)\b/i.test(value)) continue;
      seen.add(key);
      found.push(value);
      if (found.length >= 8) return found;
    }
  }
  // Some maintained project READMEs document real capabilities as a plain
  // bullet list without a dedicated "Features" heading. Use only concrete
  // action-bearing bullets as a fallback; never invent features from prose.
  if (found.length < 3) {
    const capability = /\b(generate|create|edit|build|write|transcribe|translate|summari[sz]e|chat|agent|workflow|automat|search|analy[sz]e|code|prompt|model|image|video|audio|speech|voice|design|integrat|export|collaborat|track|manage|convert|extract|deploy|debug|test|plan|research|learn|teach|support|connect|query|read|write|invoke|monitor|compare|record|meeting|memory|permission)\b/i;
    const ignoredSection = /^(installation|install|quick ?start|getting started|usage|development|contributing|license|acknowledg?ments|credits|support|faq|table of contents)$/i;
    let inIgnoredSection = false;
    for (const line of lines) {
      const heading = line.match(/^\s*#{1,4}\s+(.+)$/);
      if (heading) {
        inIgnoredSection = ignoredSection.test(heading[1].replace(/[*_`]/g, "").trim());
        continue;
      }
      if (inIgnoredSection) continue;
      const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
      if (!bullet) continue;
      const value = bullet[1].replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/`([^`]+)`/g, "$1").replace(/<[^>]+>/g, " ")
        .replace(/[*_~]/g, "").replace(/\s+/g, " ").trim();
      const key = value.toLowerCase();
      if (value.length < 24 || value.length > 220 || seen.has(key) || !capability.test(value)) continue;
      if (/^(install|run|npm|pnpm|yarn|cargo|pip|docker|git clone|cd )\b/i.test(value)) continue;
      seen.add(key);
      found.push(value);
      if (found.length >= 8) break;
    }
  }
  return found.slice(0, 8);
}

async function readGitHubReadme(itemUrl: string, officialUrl: string): Promise<{ checked: boolean; url: string | null; summary: string; features: string[] }> {
  const empty = { checked: false, url: null, summary: "", features: [] as string[] };
  try {
    const repositoryUrl = allowedHttpsUrl(itemUrl);
    const official = allowedHttpsUrl(officialUrl);
    if (!repositoryUrl || !official || repositoryUrl.hostname.toLowerCase() !== "github.com") return empty;
    const parts = repositoryUrl.pathname.split("/").filter(Boolean);
    if (parts.length < 2 || !/^[a-z0-9_.-]+$/i.test(parts[0]) || !/^[a-z0-9_.-]+$/i.test(parts[1])) return empty;
    const owner = parts[0];
    const repository = parts[1].replace(/\.git$/i, "");
    const apiUrl = `https://api.github.com/repos/${owner}/${repository}/readme`;
    const response = await fetch(apiUrl, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "AnjalAI-DirectoryBot/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return empty;
    const payload = await response.json() as { content?: string; encoding?: string; size?: number; html_url?: string };
    if (payload.encoding !== "base64" || typeof payload.content !== "string" || (payload.size || 0) > 250000) return empty;
    const binary = atob(payload.content.replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const markdown = new TextDecoder().decode(bytes);
    const officialHost = official.hostname.toLowerCase().replace(/^www\./, "");
    const linkedHosts = [...markdown.matchAll(/https:\/\/[^\s<>)\]]+/gi)]
      .map(match => allowedHttpsUrl(match[0].replace(/[.,;]+$/, ""))?.hostname.toLowerCase().replace(/^www\./, "") || "")
      .filter(Boolean);
    if (!linkedHosts.includes(officialHost)) return empty;
    return {
      checked: true,
      url: payload.html_url || apiUrl,
      summary: markdown.slice(0, 1800).replace(/[#>*_`\[\]()]/g, " ").replace(/\s+/g, " "),
      features: extractMarkdownFeatures(markdown),
    };
  } catch {
    return empty;
  }
}

async function readHomepage(raw: string): Promise<{ title: string; description: string; finalUrl: string; features: string[] } | null> {
  let url = allowedHttpsUrl(raw);
  if (!url) return null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "AnjalAI-DirectoryBot/1.0 (+https://anjal-ai-directory.vercel.app)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(10000),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) return null;
      const next = allowedHttpsUrl(new URL(location, url).toString());
      if (!next || next.hostname.toLowerCase() !== url.hostname.toLowerCase()) return null;
      url = next;
      continue;
    }
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) return null;
    const length = Number(response.headers.get("content-length") || "0");
    if (length > 700000) return null;
    const reader = response.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < 700000) {
      const { done, value } = await reader.read();
      if (done) break;
      const part = value.subarray(0, 700000 - total);
      chunks.push(part); total += part.length;
      if (part.length < value.length) break;
    }
    try { await reader.cancel(); } catch { /* response body already closed */ }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const html = new TextDecoder().decode(bytes);
    const title = decodeHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || meta(html, "og:title"));
    const description = meta(html, "description") || meta(html, "og:description");
    if (title.length < 4 || description.length < 45) return null;
    return { title: title.slice(0, 180), description: description.slice(0, 500), finalUrl: url.toString(), features: extractOfficialFeatures(html) };
  }
  return null;
}


async function deliverPendingToolNotifications(supabase: any) {
  const result = { processed: 0, sent: 0, noSubscribers: 0, deferred: 0 };
  try {
    const { data: config, error: configError } = await supabase.rpc("get_push_runtime_config");
    if (configError || !config?.vapid_public_key || !config?.vapid_private_key) {
      console.error("Tool notification delivery skipped: VAPID configuration unavailable");
      return result;
    }
    webpush.setVapidDetails(
      config.vapid_subject || "mailto:hello@anjal.ai",
      config.vapid_public_key,
      config.vapid_private_key,
    );

    const { data: queue, error: queueError } = await supabase
      .from("ai_tool_publish_notification_outbox")
      .select("id, discovery_id, attempts")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(50);
    if (queueError) throw queueError;
    if (!queue?.length) return result;

    const { data: subscriptions, error: subscriptionError } = await supabase
      .from("push_subscriptions")
      .select("id, subscription")
      .eq("enabled", true)
      .limit(5000);
    if (subscriptionError) throw subscriptionError;

    for (const item of queue) {
      result.processed++;
      const { data: tool, error: toolError } = await supabase
        .from("ai_tool_discoveries")
        .select("id, name, slug, short_description")
        .eq("id", item.discovery_id)
        .eq("verification_status", "verified")
        .eq("publication_status", "published")
        .maybeSingle();
      if (toolError) {
        result.deferred++;
        console.error("Tool notification lookup failed", toolError.message);
        continue;
      }
      if (!tool) {
        await supabase.from("ai_tool_publish_notification_outbox")
          .delete().eq("id", item.id);
        continue;
      }
      if (!subscriptions?.length) {
        await supabase.from("ai_tool_publish_notification_outbox")
          .update({ status: "no_subscribers", attempts: item.attempts + 1 })
          .eq("id", item.id).eq("status", "pending");
        result.noSubscribers++;
        continue;
      }

      const payload = JSON.stringify({
        title: `New AI tool: ${tool.name}`,
        body: (tool.short_description || "A newly verified AI tool is ready to explore.").slice(0, 160),
        url: `/tool/${encodeURIComponent(tool.slug)}`,
        tag: `anjal-tool-${tool.id}`,
      });
      let failed = 0;
      for (const row of subscriptions) {
        // Old rows may predate strict host validation. Never let web-push make
        // a server-side request to an arbitrary endpoint stored in the DB.
        if (!isAllowedPushEndpoint(row.subscription?.endpoint)) {
          await supabase.from("push_subscriptions").delete().eq("id", row.id);
          continue;
        }
        try {
          await webpush.sendNotification(row.subscription, payload);
        } catch (error) {
          const statusCode = (error as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await supabase.from("push_subscriptions").delete().eq("id", row.id);
          } else {
            failed++;
            console.error("New-tool push delivery failed", statusCode || "unknown");
          }
        }
      }

      if (failed === 0) {
        const { error } = await supabase.from("ai_tool_publish_notification_outbox")
          .update({ status: "sent", attempts: item.attempts + 1, sent_at: new Date().toISOString(), last_error: null })
          .eq("id", item.id).eq("status", "pending");
        if (error) {
          result.deferred++;
          console.error("Could not mark tool notification sent", error.message);
        } else {
          result.sent++;
        }
      } else {
        await supabase.from("ai_tool_publish_notification_outbox")
          .update({ attempts: item.attempts + 1, last_error: `${failed} push delivery attempt(s) failed` })
          .eq("id", item.id).eq("status", "pending");
        result.deferred++;
      }
    }
  } catch (error) {
    console.error("New-tool notifications failed without interrupting verification", error);
  }
  return result;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supplied = req.headers.get("x-autopilot-secret");
  if (!supplied) return json({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Server configuration incomplete" }, 503);
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: config, error: configError } = await supabase.from("ai_tool_autopilot_config")
    .select("secret_hash").eq("id", 1).maybeSingle();
  if (configError || !config?.secret_hash) return json({ error: "Server configuration incomplete" }, 503);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  const suppliedHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (suppliedHash !== config.secret_hash) return json({ error: "Unauthorized" }, 401);

  const run = await supabase.from("ai_tool_discovery_runs").insert({ status: "running", sources_checked: 0 })
    .select("id").single();
  if (run.error || !run.data?.id) return json({ error: "Could not create verification run log" }, 500);
  // Revisit both fresh discoveries and the review queue. Ordering by updated_at
  // lets reviewed candidates rotate through the queue instead of retrying the same oldest rows.
  const reviewQueue = await supabase.from("ai_tool_discoveries")
    .select("id,name,slug,official_url,category,short_description,source_evidence,features,verification_status,publication_status")
    .in("verification_status", ["pending", "needs_review"])
    .in("publication_status", ["discovered", "needs_review"])
    .order("updated_at", { ascending: true }).limit(30);
  if (reviewQueue.error) {
    await supabase.from("ai_tool_discovery_runs").update({ status: "failed", run_finished_at: new Date().toISOString(), error_summary: reviewQueue.error.message.slice(0, 4000) }).eq("id", run.data.id);
    return json({ error: "Could not load pending and review-queue discoveries" }, 500);
  }

  // Recheck older records that were published before official feature evidence became mandatory.
  // This prevents legacy rows without three verified capabilities from remaining published indefinitely.
  const legacyPublished = await supabase.from("ai_tool_discoveries")
    .select("id,name,slug,official_url,category,short_description,source_evidence,features")
    .eq("verification_status", "verified").eq("publication_status", "published")
    .order("updated_at", { ascending: true }).limit(100);
  if (legacyPublished.error) {
    await supabase.from("ai_tool_discovery_runs").update({ status: "failed", run_finished_at: new Date().toISOString(), error_summary: legacyPublished.error.message.slice(0, 4000) }).eq("id", run.data.id);
    return json({ error: "Could not load legacy published records for evidence recheck" }, 500);
  }

  const queueCandidates = (reviewQueue.data || []).map((candidate: any) => ({ ...candidate, _recheckPublished: false }));
  const legacyCandidates = (legacyPublished.data || [])
    .filter((candidate: any) => !Array.isArray(candidate.features) || candidate.features.filter((value: unknown) => typeof value === "string" && value.trim().length >= 15).length < 3)
    .slice(0, 30)
    .map((candidate: any) => ({ ...candidate, _recheckPublished: true }));
  const candidates = [...queueCandidates, ...legacyCandidates];

  let published = 0, needsReview = 0, rejected = 0;
  const errors: string[] = [];
  for (const candidate of candidates) {
    const expectedVerificationStatus = candidate._recheckPublished ? "verified" : candidate.verification_status;
    const expectedPublicationStatus = candidate._recheckPublished ? "published" : candidate.publication_status;
    const safeUrl = allowedHttpsUrl(candidate.official_url);
    if (!safeUrl) {
      rejected++;
      const update = await supabase.from("ai_tool_discoveries").update({
        verification_status: "failed", publication_status: "rejected",
        rejection_reason: "URL failed HTTPS and public-host validation",
        updated_at: new Date().toISOString(),
      }).eq("id", candidate.id).eq("verification_status", expectedVerificationStatus).eq("publication_status", expectedPublicationStatus);
      if (update.error) errors.push(candidate.name + ": " + update.error.message);
      continue;
    }

    let page: { title: string; description: string; finalUrl: string; features: string[] } | null = null;
    try { page = await readHomepage(candidate.official_url); }
    catch (error) { errors.push(candidate.name + ": homepage check failed: " + (error instanceof Error ? error.message : String(error))); }

    const evidence = candidate.source_evidence && typeof candidate.source_evidence === "object"
      ? candidate.source_evidence as Record<string, unknown> : {};
    const sourceEvidencePresent = typeof evidence.item_url === "string" && /^https:\/\//.test(evidence.item_url) &&
      typeof evidence.feed_url === "string" && /^https:\/\//.test(evidence.feed_url);
    const repositoryEvidence = page && page.features.length < 3 && typeof evidence.item_url === "string"
      ? await readGitHubReadme(evidence.item_url, candidate.official_url)
      : { checked: false, url: null, summary: "", features: [] as string[] };
    const verifiedFeatures = [...new Set([...(page?.features || []), ...repositoryEvidence.features])].slice(0, 8);
    const pageText = page ? (page.title + " " + page.description) : "";
    const evidenceText = pageText + " " + (candidate.short_description || "") + " " + repositoryEvidence.summary;
    // Require AI to be a core part of the combined official-page and discovery evidence, not a passing mention.
    const aiSignal = /\b(ai[- ]powered|artificial intelligence|machine learning|large language model|llm|generative ai|ai assistant|ai agent|agentic|claude code|codex|cursor|text[- ]to[- ]image|image generation|video generation|speech synthesis|model context protocol|mcp server|ai observability|ai tooling)\b/i.test(evidenceText);
    const toolFunctionSignal = /\b(generate|create|edit|build|write|transcribe|translate|summarize|chat|assistant|agent|workflow|automation|search|analy[sz]e|coding|prompt|model|inference|image|video|audio|speech|voice|design|developer tool|ide|api|mcp)\b/i.test(evidenceText);
    const collectionPage = /\b(awesome|handbook|directory|list of|collection|catalog|catalogue|whitepaper|white paper|tutorial|documentation)\b/i.test(candidate.name + " " + pageText + " " + repositoryEvidence.summary);
    const aiRelevant = aiSignal && toolFunctionSignal;
    const nameTokens = candidate.name.toLowerCase().split(/[^a-z0-9]+/).filter((token: string) => token.length >= 4 && !["tool","platform","online","official"].includes(token));
    const identityText = pageText + " " + candidate.official_url + " " +
      (typeof evidence.item_url === "string" ? evidence.item_url : "");
    // Brand identity may be present in the official URL or its linked source
    // repository even when the homepage title uses a localized spelling.
    const nameMatch = nameTokens.length > 0 && nameTokens.some((token: string) =>
      pageText.toLowerCase().includes(token) || identityText.toLowerCase().includes(token)
    );
    const score = (safeUrl ? 20 : 0) + (page ? 25 : 0) + (page && page.description.length >= 80 ? 10 : 0) +
      (aiRelevant ? 25 : 0) + (nameMatch ? 10 : 0) + (sourceEvidencePresent ? 10 : 0);
    const hasVerifiedFeatures = Boolean(page && verifiedFeatures.length >= 3);
    const canAutoPublish = Boolean(page && hasVerifiedFeatures && aiRelevant && !collectionPage && nameMatch && sourceEvidencePresent && score >= 90);
    const category = candidate.category || inferCategory((candidate.name || "") + " " + (candidate.short_description || ""));
    // Generate a title for Anjal's directory page, not a copy of the provider homepage title.
    const seoTitle = page ? buildDirectorySeoTitle(candidate.name, category) : null;
    const seoDescription = page ? (page.description.length <= 160 ? page.description : page.description.slice(0, 157) + "...") : null;
    const now = new Date().toISOString();
    const update = await supabase.from("ai_tool_discoveries").update({
      category,
      seo_title: canAutoPublish ? seoTitle : null,
      seo_description: canAutoPublish ? seoDescription : null,
      short_description: canAutoPublish ? page!.description : candidate.short_description,
      full_description: canAutoPublish ? page!.description : undefined,
      features: canAutoPublish ? verifiedFeatures : [],
      pricing_status: "unverified",
      quality_score: score,
      verification_status: canAutoPublish ? "verified" : "needs_review",
      publication_status: canAutoPublish ? "published" : "needs_review",
      verified_at: canAutoPublish ? now : null,
      published_at: canAutoPublish ? now : null,
      rejection_reason: canAutoPublish ? null : (!page ? "Official homepage did not provide a usable HTML title and meta description; manual review required" : !hasVerifiedFeatures ? "Could not verify at least three distinct capabilities from the official homepage or its linked GitHub README; manual review required" : "Automated evidence checks were inconclusive; manual review required"),
      source_evidence: {
        ...evidence,
        automated_verification: {
          homepage_reachable: Boolean(page),
          homepage_title: page?.title || null,
          homepage_description: page?.description || null,
          verified_features: verifiedFeatures,
          verified_feature_count: verifiedFeatures.length,
          github_readme_checked: repositoryEvidence.checked,
          github_readme_url: repositoryEvidence.url,
          github_readme_features: repositoryEvidence.features,
          final_url: page?.finalUrl || null,
          ai_relevance: aiRelevant,
          ai_signal: aiSignal,
          tool_function_signal: toolFunctionSignal,
          collection_page: collectionPage,
          name_match: nameMatch,
          source_evidence_present: sourceEvidencePresent,
          quality_score: score,
          published_automatically: canAutoPublish,
          checked_at: now,
        },
      },
      updated_at: now,
    }).eq("id", candidate.id).eq("verification_status", expectedVerificationStatus).eq("publication_status", expectedPublicationStatus);
    if (update.error) { errors.push(candidate.name + ": " + update.error.message); continue; }
    if (canAutoPublish) published++; else needsReview++;
  }

  const finalStatus = errors.length ? (published + needsReview + rejected > 0 ? "partial" : "failed") : "completed";
  const runUpdate = await supabase.from("ai_tool_discovery_runs").update({
    status: finalStatus, run_finished_at: new Date().toISOString(),
    candidates_found: candidates.length, verified_count: published,
    published_count: published, rejected_count: rejected,
    error_summary: errors.length ? errors.slice(0, 15).join("\n").slice(0, 4000) : null,
    metrics: {
      checked: candidates.length,
      pending_checked: queueCandidates.filter((candidate: any) => candidate.verification_status === "pending").length,
      review_queue_checked: queueCandidates.filter((candidate: any) => candidate.verification_status === "needs_review").length,
      legacy_rechecked: legacyCandidates.length,
      published, needs_review: needsReview, rejected, auto_publish_threshold: 90,
    },
  }).eq("id", run.data.id);
  if (runUpdate.error) return json({ status: "partial", error: "Verification ran but metrics update failed", published }, 500);
  const notifications = await deliverPendingToolNotifications(supabase);
  return json({
    status: finalStatus,
    checked: candidates.length,
    pendingChecked: queueCandidates.filter((candidate: any) => candidate.verification_status === "pending").length,
    reviewQueueChecked: queueCandidates.filter((candidate: any) => candidate.verification_status === "needs_review").length,
    legacyRechecked: legacyCandidates.length,
    published, needsReview, rejected, notifications, errors: errors.slice(0, 10),
  });
});
