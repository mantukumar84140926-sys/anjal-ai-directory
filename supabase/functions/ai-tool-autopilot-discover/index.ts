import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { constantTimeEqual } from "../_shared/push-security.ts";

type FeedSource = { name: string; url: string };
type Candidate = {
  title: string;
  url: string;
  articleUrl: string;
  description: string;
  sourceUrl: string;
  sourceName: string;
};

const DEFAULT_FEEDS: FeedSource[] = [
  { name: "Hugging Face Blog", url: "https://huggingface.co/blog/feed.xml" },
  { name: "Google Research Blog", url: "https://blog.research.google/feeds/posts/default?alt=rss" },
  { name: "OpenAI News", url: "https://openai.com/news/rss.xml" },
];
const GITHUB_SEARCH_PAGES = [1, 2];
const GITHUB_SEARCH_QUERY_COUNT = 4;

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://anjal-ai-directory.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function tag(item: string, name: string): string {
  const match = item.match(new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`, "i"));
  if (match) return decodeXml(match[1]);
  if (name === "link") {
    const attr = item.match(/<(?:[\w.-]+:)?link\b[^>]*href=["']([^"']+)["']/i);
    return attr?.[1] || "";
  }
  return "";
}

function safeUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}


// Identity is the canonical HTTPS product URL, not just its hostname.
// This allows multiple products on one platform while collapsing www/trailing-slash variants.
function normalizeOfficialUrl(url: URL): string {
  const normalized = new URL(url.toString());
  normalized.hostname = normalized.hostname.toLowerCase().replace(/^www\./, "");
  normalized.search = "";
  normalized.hash = "";
  if (normalized.pathname.length > 1) {
    normalized.pathname = normalized.pathname.replace(/\/+$/, "");
  }
  return normalized.toString().replace(/\/$/, normalized.pathname === "/" ? "" : "/");
}


function inferCategory(text: string): string {
  const value = text.toLowerCase();
  if (/image|image generation|text.to.image|diffusion|stable diffusion/.test(value)) return "image-generation";
  if (/video|text.to.video|avatar video/.test(value)) return "video-generation";
  if (/audio|voice|speech|music|text.to.speech/.test(value)) return "audio-music";
  if (/code|coding|developer|programming|ide|repository/.test(value)) return "coding";
  if (/write|writing|content|copywriting/.test(value)) return "writing";
  if (/research|paper|scientific|search engine/.test(value)) return "research";
  if (/education|learning|tutor|study/.test(value)) return "education";
  if (/marketing|seo|sales|advertising/.test(value)) return "marketing";
  if (/productivity|workflow|automation|agent/.test(value)) return "productivity";
  return "ai-assistants";
}

async function readGitHubProjects(): Promise<Candidate[]> {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const queries = [
    `"AI tool" created:>=${since} stars:>=1`,
    `"AI agent" created:>=${since} stars:>=1`,
    `LLM created:>=${since} stars:>=1`,
    `generative AI created:>=${since} stars:>=1`,
  ];
  const found = new Map<string, {
    name?: string; description?: string | null; html_url?: string;
    homepage?: string | null; archived?: boolean; fork?: boolean; topics?: string[];
  }>();
  // Search recently updated repositories and paginate so popular older matches
  // do not permanently occupy the first page and starve discovery of new tools.
  const searchPages = GITHUB_SEARCH_PAGES;
  for (const query of queries) {
    for (const page of searchPages) {
      const res = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=25&page=${page}`, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "AnjalAI-DirectoryBot/1.0" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`GitHub discovery: HTTP ${res.status}`);
      const payload = await res.json() as { items?: Array<{
        name?: string; description?: string | null; html_url?: string;
        homepage?: string | null; archived?: boolean; fork?: boolean; topics?: string[];
      }> };
      for (const item of payload.items || []) found.set(String(item.html_url || item.name), item);
    }
  }
  return [...found.values()].flatMap((repo) => {
    const homepage = safeUrl(repo.homepage || "");
    const description = String(repo.description || "").trim();
    if (!homepage || repo.archived || repo.fork || !repo.name || description.length < 35) return [];
    if (/github\.com$/i.test(homepage.hostname) || /social|discord|twitter|linkedin/i.test(homepage.hostname)) return [];
    const relevance = /\b(ai|artificial intelligence|machine learning|llm|agent|generative|diffusion|neural)\b/i
      .test(`${repo.name} ${description} ${(repo.topics || []).join(" ")}`);
    if (!relevance) return [];
    return [{
      title: repo.name.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).slice(0, 100),
      url: homepage.toString(),
      articleUrl: repo.html_url || homepage.toString(),
      description: description.slice(0, 1200),
      sourceUrl: "https://api.github.com/search/repositories",
      sourceName: "GitHub AI tool repositories",
    }];
  });
}
async function readFeed(source: FeedSource): Promise<Candidate[]> {
  const res = await fetch(source.url, {
    headers: { "User-Agent": "AnjalAI-DirectoryBot/1.0 (+https://anjal-ai-directory.vercel.app)" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`${source.name}: HTTP ${res.status}`);

  const xml = await res.text();
  const items = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)\s*>/gi)].slice(0, 30);
  const candidates: Candidate[] = [];

  for (const match of items) {
    const item = match[1];
    const title = tag(item, "title").slice(0, 180);
    const articleUrl = safeUrl(tag(item, "link"));
    const descriptionRaw = tag(item, "description") || tag(item, "summary") || tag(item, "content");
    const description = descriptionRaw.slice(0, 1200);
    if (!title || !articleUrl) continue;

    // The article URL is evidence, not the product homepage. Require a distinct
    // external HTTPS link so a publisher article is never mislabeled as a tool.
    const sourceHost = new URL(source.url).hostname.replace(/^www\./, "");
    const ignoredHosts = /(^|\.)(linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|tiktok\.com)$/i;
    const hrefs = [...item.matchAll(/href=["'](https:\/\/[^"'\s<>]+)["']/gi)].map((entry) => entry[1]);
    const productUrl = hrefs.map(safeUrl).find((candidate) =>
      candidate &&
      candidate.hostname.replace(/^www\./, "") !== sourceHost &&
      !ignoredHosts.test(candidate.hostname) &&
      !candidate.hostname.endsWith(".google.com")
    );
    if (!productUrl) continue;

    candidates.push({
      title,
      url: productUrl.toString(),
      articleUrl: articleUrl.toString(),
      description,
      sourceUrl: source.url,
      sourceName: source.name,
    });
  }
  return candidates;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const supplied = req.headers.get("x-autopilot-secret");
  if (!supplied) return response({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return response({ error: "Server configuration incomplete" }, 503);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: config, error: configError } = await supabase
    .from("ai_tool_autopilot_config")
    .select("secret_hash")
    .eq("id", 1)
    .maybeSingle();
  if (configError || !config?.secret_hash) {
    console.error("Autopilot authentication configuration unavailable");
    return response({ error: "Server configuration incomplete" }, 503);
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  const suppliedHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  if (!constantTimeEqual(suppliedHash, config.secret_hash)) {
    return response({ error: "Unauthorized" }, 401);
  }
  const runStartedAt = new Date().toISOString();
  const runInsert = await supabase.from("ai_tool_discovery_runs").insert({
    status: "running",
    run_started_at: runStartedAt,
    sources_checked: DEFAULT_FEEDS.length + 1,
  }).select("id").single();

  if (runInsert.error || !runInsert.data?.id) {
    return response({ error: "Could not create discovery run log" }, 500);
  }

  const runId = runInsert.data.id;
  let candidatesFound = 0;
  let recordsInserted = 0;
  let duplicateOrSkipped = 0;
  const errors: string[] = [];

  const sources = [...DEFAULT_FEEDS];
  for (const source of sources) {
    try {
      const entries = await readFeed(source);
      candidatesFound += entries.length;

      for (const entry of entries) {
        const url = safeUrl(entry.url);
        if (!url) {
          duplicateOrSkipped++;
          continue;
        }

        const domain = url.hostname.toLowerCase().replace(/^www\./, "");
        const slug = entry.title.toLowerCase().normalize("NFKD")
          .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
        if (!slug) {
          duplicateOrSkipped++;
          continue;
        }

        const { data, error } = await supabase.from("ai_tool_discoveries").upsert({
          name: entry.title,
          slug,
          official_url: url.toString(),
          normalized_domain: domain,
          normalized_url: normalizeOfficialUrl(url),
          source_url: entry.sourceUrl,
          short_description: entry.description.slice(0, 300) || `Candidate discovered from ${entry.sourceName}.`,
          full_description: entry.description || null,
          source_evidence: {
            feed: entry.sourceName,
            feed_url: entry.sourceUrl,
            item_url: entry.articleUrl,
            candidate_url: entry.url,
            discovered_by: "rss",
          },
          verification_status: "pending",
          publication_status: "discovered",
        }, { onConflict: "normalized_url", ignoreDuplicates: true }).select("id");

        if (error) {
          errors.push(`${entry.title}: ${error.message}`);
        } else if (data?.length) {
          recordsInserted += data.length;
        } else {
          duplicateOrSkipped++;
        }
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }


  try {
    const githubCandidates = await readGitHubProjects();
    candidatesFound += githubCandidates.length;
    for (const entry of githubCandidates) {
      const url = safeUrl(entry.url);
      if (!url) { duplicateOrSkipped++; continue; }
      const domain = url.hostname.toLowerCase().replace(/^www\./, "");
      const slug = entry.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
      if (!slug) { duplicateOrSkipped++; continue; }
      const { data, error } = await supabase.from("ai_tool_discoveries").upsert({
        name: entry.title,
        slug,
        official_url: url.toString(),
        normalized_domain: domain,
        normalized_url: normalizeOfficialUrl(url),
        source_url: entry.sourceUrl,
        category: inferCategory(`${entry.title} ${entry.description}`),
        short_description: entry.description.slice(0, 300),
        full_description: entry.description,
        source_evidence: { feed: entry.sourceName, feed_url: entry.sourceUrl, item_url: entry.articleUrl, candidate_url: entry.url, discovered_by: "github-search" },
        verification_status: "pending",
        publication_status: "discovered",
      }, { onConflict: "normalized_url", ignoreDuplicates: true }).select("id");
      if (error) errors.push(`${entry.title}: ${error.message}`);
      else if (data?.length) recordsInserted += data.length;
      else duplicateOrSkipped++;
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  const runStatus = errors.length
    ? (recordsInserted > 0 ? "partial" : "failed")
    : "completed";

  const runUpdate = await supabase.from("ai_tool_discovery_runs").update({
    status: runStatus,
    run_finished_at: new Date().toISOString(),
    candidates_found: candidatesFound,
    error_summary: errors.length ? errors.slice(0, 20).join("\\n").slice(0, 4000) : null,
    metrics: {
      records_inserted: recordsInserted,
      duplicates_or_skipped: duplicateOrSkipped,
      feeds_checked: DEFAULT_FEEDS.length,
      github_search_checked: true,
      github_search_requests: GITHUB_SEARCH_QUERY_COUNT * GITHUB_SEARCH_PAGES.length,
      github_sort: "updated",
      github_pages_per_query: GITHUB_SEARCH_PAGES.length,
    },
  }).eq("id", runId);

  if (runUpdate.error) {
    return response({
      status: "partial",
      runId,
      error: "Discovery finished but run metrics could not be saved",
      recordsInserted,
    }, 500);
  }

  return response({
    status: runStatus,
    runId,
    feedsChecked: DEFAULT_FEEDS.length,
    githubSearchChecked: true,
    githubSearchRequests: GITHUB_SEARCH_QUERY_COUNT * GITHUB_SEARCH_PAGES.length,
    githubSort: "updated",
    candidatesFound,
    recordsInserted,
    duplicatesOrSkipped: duplicateOrSkipped,
    errors: errors.slice(0, 10),
    note: "Candidates remain pending until the verification function checks their official homepage.",
  });
});
