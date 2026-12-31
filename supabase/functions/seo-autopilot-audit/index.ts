import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { constantTimeEqual } from "../_shared/push-security.ts";

const SITE_ORIGIN = "https://anjal-ai-directory.vercel.app";
const MAX_URLS_PER_RUN = 80;
const MAX_SITEMAP_URLS = 50000;
const MAX_HTML_BYTES = 900_000;
const USER_AGENT = "AnjalAI-SEO-Auditor/1.0 (+https://anjal-ai-directory.vercel.app)";
const corsHeaders = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

type Issue = {
  url: string;
  issue_code: string;
  severity: "critical" | "high" | "medium" | "low";
  message: string;
  recommendation: string;
  observed_value?: string;
};

function sameSiteUrl(raw: string, base = SITE_ORIGIN): URL | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== "https:" || url.origin !== SITE_ORIGIN || url.username || url.password) return null;
    url.hash = "";
    return url;
  } catch { return null; }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function attr(tag: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(new RegExp("(?:^|\\s)" + escaped + "\\s*=\\s*([\\\"'])(.*?)\\1", "i"));
  return match?.[2] ? decodeEntities(match[2].trim()) : "";
}

function metaContent(html: string, key: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const name = attr(tag, "name") || attr(tag, "property");
    if (name.toLowerCase() === key.toLowerCase()) return attr(tag, "content");
  }
  return "";
}

function cleanText(html: string): string {
  return decodeEntities(html
    .replace(/<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

function canonicalize(raw: string): string | null {
  const url = sameSiteUrl(raw);
  if (!url) return null;
  url.search = "";
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : "/";
  return url.origin + path;
}

async function readTextLimited(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value.subarray(0, maxBytes - total);
    chunks.push(chunk);
    total += chunk.length;
    if (chunk.length < value.length) break;
  }
  try { await reader.cancel(); } catch { /* stream already closed */ }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder().decode(bytes);
}

async function fetchSameSite(rawUrl: string, maxBytes = MAX_HTML_BYTES): Promise<{ ok: boolean; status: number; url: string; html: string; error?: string }> {
  const initialUrl = sameSiteUrl(rawUrl);
  if (!initialUrl) return { ok: false, status: 0, url: rawUrl, html: "", error: "URL is outside the audited site" };
  let current: URL = initialUrl;
  for (let attempt = 0; attempt < 4; attempt++) {
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,application/xml,text/plain" },
        signal: AbortSignal.timeout(12000),
      });
    } catch (error) {
      return { ok: false, status: 0, url: current.toString(), html: "", error: error instanceof Error ? error.message : String(error) };
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      const next: URL | null = location ? sameSiteUrl(location, current.toString()) : null;
      if (!next) return { ok: false, status: response.status, url: current.toString(), html: "", error: "Redirect leaves the canonical site origin" };
      current = next;
      continue;
    }
    if (!response.ok) return { ok: false, status: response.status, url: current.toString(), html: "", error: "HTTP response was not successful" };
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml|application\/xml|text\/plain/i.test(contentType)) {
      return { ok: false, status: response.status, url: current.toString(), html: "", error: "Unexpected content type: " + contentType };
    }
    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > maxBytes) return { ok: false, status: response.status, url: current.toString(), html: "", error: "Response exceeds audit size limit" };
    const html = await readTextLimited(response, maxBytes);
    return { ok: true, status: response.status, url: current.toString(), html };
  }
  return { ok: false, status: 0, url: current.toString(), html: "", error: "Too many redirects" };
}

async function getSitemapUrls(): Promise<{ urls: string[]; issues: Issue[]; sitemapUrl: string }> {
  const issues: Issue[] = [];
  const robots = await fetchSameSite(SITE_ORIGIN + "/robots.txt", 100_000);
  let sitemapUrl = SITE_ORIGIN + "/sitemap.xml";
  if (robots.ok) {
    const directive = robots.html.match(/^\s*Sitemap:\s*(https?:\/\/\S+)/im)?.[1];
    if (directive) {
      const parsed = sameSiteUrl(directive);
      if (parsed) sitemapUrl = parsed.toString();
      else issues.push({ url: SITE_ORIGIN + "/robots.txt", issue_code: "robots_external_sitemap", severity: "high", message: "robots.txt points to a sitemap outside the production site", recommendation: "Update the Sitemap directive to the production sitemap URL." });
    } else {
      issues.push({ url: SITE_ORIGIN + "/robots.txt", issue_code: "robots_missing_sitemap_directive", severity: "low", message: "robots.txt does not advertise the sitemap location", recommendation: "Add a Sitemap directive that points to the canonical production sitemap URL." });
    }
    if (/^Disallow:\s*\/\s*$/im.test(robots.html)) {
      issues.push({ url: SITE_ORIGIN + "/robots.txt", issue_code: "robots_blocks_all", severity: "critical", message: "robots.txt appears to disallow crawling of the entire site", recommendation: "Review the robots.txt rules and allow crawling of public pages intended for search." });
    }
  } else {
    issues.push({ url: SITE_ORIGIN + "/robots.txt", issue_code: "robots_unavailable", severity: "high", message: "robots.txt could not be fetched successfully", recommendation: "Restore a public robots.txt response and verify it does not block important site sections." });
  }

  const first = await fetchSameSite(sitemapUrl, 2_000_000);
  if (!first.ok) {
    issues.push({ url: sitemapUrl, issue_code: "sitemap_unavailable", severity: "critical", message: "The sitemap URL referenced by robots.txt could not be fetched", recommendation: "Restore the sitemap endpoint, return valid XML and keep the robots.txt Sitemap directive aligned with it.", observed_value: first.error || String(first.status) });
    return { urls: [], issues, sitemapUrl };
  }

  const sitemapDocuments = [first.html];
  const firstIsIndex = /<sitemapindex\b/i.test(first.html);
  if (firstIsIndex) {
    const childUrls = [...first.html.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)]
      .map(match => decodeEntities(match[1].trim()))
      .map(value => sameSiteUrl(value))
      .filter((value): value is URL => Boolean(value))
      .slice(0, 5);
    for (const child of childUrls) {
      const childResult = await fetchSameSite(child.toString(), 2_000_000);
      if (childResult.ok) { sitemapDocuments.push(childResult.html); }
      else issues.push({ url: child.toString(), issue_code: "child_sitemap_unavailable", severity: "high", message: "A child sitemap could not be fetched", recommendation: "Check the child sitemap route and ensure the sitemap index references a valid XML file.", observed_value: childResult.error || String(childResult.status) });
    }
  }

  const seen = new Set<string>();
  const urls: string[] = [];
  for (const document of sitemapDocuments) {
    for (const match of document.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)) {
      const parsed = sameSiteUrl(decodeEntities(match[1].trim()));
      if (!parsed) continue;
      const value = parsed.toString();
      if (seen.has(value)) {
        issues.push({ url: value, issue_code: "duplicate_sitemap_url", severity: "medium", message: "The same URL appears more than once in the sitemap", recommendation: "Remove duplicate URL entries from the generated sitemap." });
        continue;
      }
      seen.add(value);
      urls.push(value);
      if (urls.length >= MAX_SITEMAP_URLS) break;
    }
    if (urls.length >= MAX_SITEMAP_URLS) break;
  }
  if (!urls.length) issues.push({ url: sitemapUrl, issue_code: "sitemap_empty", severity: "critical", message: "The sitemap contains no valid same-origin URLs", recommendation: "Generate a valid sitemap with canonical production URLs and at least the main indexable landing pages." });
  return { urls, issues, sitemapUrl };
}

function inspectPage(url: string, html: string, finalUrl: string): { issues: Issue[]; title: string; description: string; words: number; metrics: Record<string, number | boolean> } {
  const issues: Issue[] = [];
  const title = decodeEntities(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  const description = metaContent(html, "description");
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) || []).find(tag => attr(tag, "rel").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTag ? canonicalize(attr(canonicalTag, "href")) : null;
  const expectedCanonical = canonicalize(url);
  const robots = metaContent(html, "robots").toLowerCase();
  const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
  const words = cleanText(html).split(/\s+/).filter(Boolean).length;
  const jsonLdScripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  let validJsonLd = false;
  for (const script of jsonLdScripts) {
    try { JSON.parse(script[1]); validJsonLd = true; } catch { /* continue to next JSON-LD block */ }
  }
  const ogTitle = metaContent(html, "og:title");
  const ogDescription = metaContent(html, "og:description");

  if (title.length < 25) issues.push({ url, issue_code: "title_missing_or_short", severity: "high", message: "Page title is missing or too short", recommendation: "Write a unique, descriptive title that clearly names the page topic and fits naturally within roughly 30–60 characters.", observed_value: title || "(missing)" });
  else if (title.length > 70) issues.push({ url, issue_code: "title_too_long", severity: "medium", message: "Page title is longer than the recommended display range", recommendation: "Rewrite the title to put the primary topic first and remove repeated branding or filler.", observed_value: title.slice(0, 180) });
  if (description.length < 70) issues.push({ url, issue_code: "meta_description_short_or_missing", severity: "medium", message: "Meta description is missing or too short", recommendation: "Write a useful 70–160 character summary that accurately describes the page and gives searchers a reason to visit.", observed_value: description || "(missing)" });
  else if (description.length > 170) issues.push({ url, issue_code: "meta_description_too_long", severity: "low", message: "Meta description is longer than the recommended display range", recommendation: "Trim the description to about 150–160 characters without removing the main benefit or meaning.", observed_value: description.slice(0, 220) });
  if (!canonical || canonical !== expectedCanonical) issues.push({ url, issue_code: "canonical_missing_or_wrong", severity: "high", message: "Page does not expose the expected self-referencing canonical URL", recommendation: "Add one canonical link that points to this page's clean production URL and matches the sitemap URL.", observed_value: canonical || "(missing)" });
  if (/noindex|none/.test(robots)) issues.push({ url, issue_code: "noindex_in_sitemap", severity: "high", message: "A URL in the sitemap is marked noindex", recommendation: "Either remove the URL from the sitemap or review the noindex rule if the page should be searchable.", observed_value: robots });
  if (h1Count === 0) issues.push({ url, issue_code: "missing_h1", severity: "medium", message: "Page has no H1 heading in its HTML", recommendation: "Add one clear H1 that describes the page's main topic." });
  if (h1Count > 1) issues.push({ url, issue_code: "multiple_h1", severity: "low", message: "Page contains more than one H1 heading", recommendation: "Keep one primary H1 and use H2/H3 for supporting sections.", observed_value: String(h1Count) });
  if (words < 180) issues.push({ url, issue_code: "thin_content", severity: "medium", message: "Page has fewer than 180 visible words in its HTML", recommendation: "Add genuinely useful, page-specific information, examples or comparisons. Do not pad the page with repeated keywords.", observed_value: String(words) });
  if (!validJsonLd) issues.push({ url, issue_code: "structured_data_missing_or_invalid", severity: "low", message: "No valid JSON-LD structured data was detected", recommendation: "Add valid structured data only when it accurately describes the visible page; validate the JSON before publishing." });
  if (!ogTitle || !ogDescription) issues.push({ url, issue_code: "social_metadata_incomplete", severity: "low", message: "Open Graph title or description is missing", recommendation: "Add matching og:title and og:description values so shared links have a useful preview." });
  if (finalUrl !== url) issues.push({ url, issue_code: "redirected_sitemap_url", severity: "medium", message: "A sitemap URL redirects instead of resolving directly", recommendation: "Update the sitemap to use the final canonical URL and avoid redirect hops.", observed_value: finalUrl });
  return { issues, title, description, words, metrics: { h1Count, validJsonLd, hasOpenGraph: Boolean(ogTitle && ogDescription) } };
}

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await task(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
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
  if (!constantTimeEqual(suppliedHash, config.secret_hash)) return json({ error: "Unauthorized" }, 401);

  const recent = await supabase.from("seo_autopilot_runs").select("id")
    .eq("status", "running").gte("started_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .limit(1).maybeSingle();
  if (recent.data?.id) return json({ error: "An SEO audit is already running", runId: recent.data.id }, 409);

  const run = await supabase.from("seo_autopilot_runs").insert({ status: "running" }).select("id").single();
  if (run.error || !run.data?.id) return json({ error: "Could not create SEO audit run" }, 500);
  const runId = run.data.id;
  const errors: string[] = [];

  try {
    const sitemap = await getSitemapUrls();
    const { data: previous } = await supabase.from("seo_autopilot_runs").select("metrics")
      .neq("id", runId).order("started_at", { ascending: false }).limit(1).maybeSingle();
    const offset = Number(previous?.metrics?.next_offset || 0) % Math.max(1, sitemap.urls.length);
    const selected = sitemap.urls.length <= MAX_URLS_PER_RUN
      ? sitemap.urls
      : [...sitemap.urls.slice(offset, offset + MAX_URLS_PER_RUN), ...sitemap.urls.slice(0, Math.max(0, offset + MAX_URLS_PER_RUN - sitemap.urls.length))];

    const pageResults = await mapLimit(selected, 8, async url => {
      const page = await fetchSameSite(url);
      if (!page.ok) {
        const issue: Issue = {
          url, issue_code: "page_unavailable", severity: page.status >= 500 || page.status === 0 ? "critical" : "high",
          message: "A URL listed in the sitemap could not be fetched successfully",
          recommendation: "Restore the page or remove the URL from the sitemap if the page is intentionally unavailable.",
          observed_value: page.error || String(page.status),
        };
        return { url, issues: [issue], title: "", description: "", words: 0, failed: true, metrics: {} as Record<string, number | boolean> };
      }
      const inspected = inspectPage(url, page.html, page.url);
      return { url, ...inspected, failed: false };
    });

    const issues: Issue[] = [...sitemap.issues];
    for (const page of pageResults) issues.push(...page.issues);
    const titleGroups = new Map<string, string[]>();
    const descriptionGroups = new Map<string, string[]>();
    for (const page of pageResults) {
      if (page.title) {
        const key = page.title.toLowerCase().replace(/\s+/g, " ").trim();
        titleGroups.set(key, [...(titleGroups.get(key) || []), page.url]);
      }
      if (page.description) {
        const key = page.description.toLowerCase().replace(/\s+/g, " ").trim();
        descriptionGroups.set(key, [...(descriptionGroups.get(key) || []), page.url]);
      }
    }
    for (const group of titleGroups.values()) if (group.length > 1) {
      for (const url of group) issues.push({ url, issue_code: "duplicate_title", severity: "medium", message: "This page shares its title with another audited URL", recommendation: "Write a unique title that distinguishes this page's search intent from the other page." });
    }
    for (const group of descriptionGroups.values()) if (group.length > 1) {
      for (const url of group) issues.push({ url, issue_code: "duplicate_meta_description", severity: "low", message: "This page shares its meta description with another audited URL", recommendation: "Write a unique summary that reflects the content and purpose of this specific page." });
    }

    if (issues.length) {
      const rows = issues.map(issue => ({ run_id: runId, ...issue }));
      for (let index = 0; index < rows.length; index += 100) {
        const { error } = await supabase.from("seo_autopilot_issues").insert(rows.slice(index, index + 100));
        if (error) throw new Error("Could not save SEO issues: " + error.message);
      }
    }

    const failedPages = pageResults.filter(page => page.failed).length;
    const nextOffset = selected.length && sitemap.urls.length > MAX_URLS_PER_RUN
      ? (offset + selected.length) % sitemap.urls.length : 0;
    const metrics = {
      sitemap_url: sitemap.sitemapUrl,
      sitemap_urls_total: sitemap.urls.length,
      urls_checked_this_run: pageResults.length,
      failed_pages: failedPages,
      next_offset: nextOffset,
      title_duplicates: [...titleGroups.values()].filter(group => group.length > 1).length,
      description_duplicates: [...descriptionGroups.values()].filter(group => group.length > 1).length,
      issue_counts: issues.reduce((counts: Record<string, number>, issue) => {
        counts[issue.severity] = (counts[issue.severity] || 0) + 1;
        return counts;
      }, {}),
      checks: ["http_status", "title", "meta_description", "canonical", "robots_noindex", "h1", "visible_word_count", "json_ld", "open_graph", "duplicate_metadata", "sitemap"],
    };
    const status = !sitemap.urls.length ? "failed" : errors.length || failedPages ? "partial" : "completed";
    const { error: updateError } = await supabase.from("seo_autopilot_runs").update({
      finished_at: new Date().toISOString(), status, urls_discovered: sitemap.urls.length,
      urls_checked: pageResults.length, issue_count: issues.length,
      error_summary: errors.length ? errors.slice(0, 20).join("\\n").slice(0, 4000) : null,
      metrics,
    }).eq("id", runId);
    if (updateError) throw updateError;
    return json({ status, runId, urlsDiscovered: sitemap.urls.length, urlsChecked: pageResults.length, issueCount: issues.length, metrics });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(message);
    await supabase.from("seo_autopilot_runs").update({
      finished_at: new Date().toISOString(), status: "failed", error_summary: message.slice(0, 4000),
    }).eq("id", runId);
    return json({ status: "failed", runId, error: message }, 500);
  }
});
