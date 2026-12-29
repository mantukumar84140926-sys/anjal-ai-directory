import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const categoryMap = {"llm-chatbot":"ai-assistants","general-other":"other","creative-tools":"design","video-image":"image-generation","marketing-seo":"marketing","productivity-automation":"productivity","ai-writing":"writing","ai-search":"research","seo":"marketing","healthcare":"other","video-editing":"video-generation","ai-tools":"other","creative":"design","audio":"audio-music","music":"audio-music","coding":"coding","developer-tools":"developer-tools","education":"education","research":"research","business":"business","presentation":"presentation","writing":"writing","design":"design","productivity":"productivity","marketing":"marketing","image-generation":"image-generation","video-generation":"video-generation","audio-music":"audio-music","ai-assistants":"ai-assistants","other":"other"};
const mapCategory = raw => categoryMap[String(raw || "").toLowerCase()] || "other";
const curatedPromptSlugs = ["enhance","cinematic","danger","studio","product","anime","background","cinematic-video","reels","thumbnail","logo","poster","caption","hooks","blog","rewrite","translate","study","flashcards","explain","debug","review","sql","business-plan","productivity","research","email","story","ad-copy","resume"];
const dir = path.join(root, "src", "data", "catalog");
const files = fs.readdirSync(dir).filter(f => f.endsWith(".ts")).sort();
const entries = [];
for (const file of files) {
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  const json = text.replace(/^export default /, "").replace(/;\s*$/, "");
  entries.push(...JSON.parse(json));
}
// Keep sitemap membership consistent with the live directory and prerendered HTML.
const normalizeName = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeUrl = value => {
  try {
    const url = new URL(String(value || ""));
    return (url.hostname + url.pathname).toLowerCase().replace(/\/+$/, "");
  } catch {
    return String(value || "").toLowerCase().trim();
  }
};
const seenNames = new Set();
const seenUrls = new Set();
const catalog = entries.filter(item => {
  if (!item?.slug) return false;
  const name = normalizeName(item.name);
  const url = normalizeUrl(item.website);
  if (!name || !url || seenNames.has(name) || seenUrls.has(url)) return false;
  seenNames.add(name);
  seenUrls.add(url);
  return true;
});
const slugs = catalog.map(item => item.slug);
const rawCategories = catalog.map(item => item.category).filter(Boolean);
const excludedToolSlugs = new Set(["atonce","experai","cheatography","perplexity-ai"]);
const uniqueSlugs = [...new Set(slugs)].filter(slug => !excludedToolSlugs.has(slug));

// Only submit tool detail URLs that have a reviewed, tool-specific editorial profile.
// Thin catalogue placeholders remain reachable to visitors but are excluded from indexing
// until their descriptions, use cases, workflow and source information are completed.
const profilesSource = fs.readFileSync(path.join(root, "src", "data", "toolProfiles.ts"), "utf8");
const profileSlugs = new Set(
  [...profilesSource.matchAll(/^(?: {2})?(?:"([^"]+)"|([a-z0-9-]+)):\s*\{/gm)]
    .map(match => match[1] || match[2])
);
const indexableToolSlugs = uniqueSlugs.filter(slug => profileSlugs.has(slug));
const withheldToolSlugs = uniqueSlugs.length - indexableToolSlugs.length;
const categorySlugs = [...new Set(rawCategories.map(mapCategory))].sort();
if (uniqueSlugs.length < 900) throw new Error(`Unexpectedly small de-duplicated catalog after exclusions: ${uniqueSlugs.length} entries`);

const origin = (process.env.VITE_SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");

// Add only autopilot listings that passed official-site feature verification and
// the same content requirements enforced by the prerenderer. Never include
// unverified, duplicate, thin or curated-catalog-overlapping records.
const autopilotToolSlugs = [];
const autopilotTools = [];
const supabaseUrl = process.env.ANJAL_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
if (supabaseUrl && supabaseKey) {
  try {
    const endpoint = new URL("/rest/v1/ai_tool_discoveries", supabaseUrl);
    endpoint.searchParams.set("select", "slug,name,official_url,short_description,seo_description,features,verification_status,publication_status");
    endpoint.searchParams.set("publication_status", "eq.published");
    endpoint.searchParams.set("verification_status", "eq.verified");
    endpoint.searchParams.set("order", "published_at.desc");
    endpoint.searchParams.set("limit", "500");
    const response = await fetch(endpoint, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}`);
    const rows = await response.json();
    const knownSlugs = new Set(uniqueSlugs);
    const knownDomains = new Set(entries.map(item => {
      try { return new URL(item.website).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
    }));
    for (const row of rows) {
      const slug = String(row.slug || "");
      const name = String(row.name || "").trim();
      const description = String(row.seo_description || row.short_description || "").trim();
      const features = Array.isArray(row.features) ? row.features.filter(value => typeof value === "string" && value.trim().length >= 15 && value.trim().length <= 180) : [];
      let website;
      try { website = new URL(row.official_url); } catch { continue; }
      const domain = website.hostname.replace(/^www\./, "").toLowerCase();
      // Keep sitemap eligibility aligned with the prerenderer; the rendered-word audit enforces page depth.
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !name || website.protocol !== "https:" ||
          description.length < 80 || new Set(features.map(value => value.trim().toLowerCase())).size < 3 ||
          knownSlugs.has(slug) || knownDomains.has(domain)) continue;
      knownSlugs.add(slug);
      knownDomains.add(domain);
      autopilotToolSlugs.push(slug);
      autopilotTools.push({
        id: row.id, name, slug, official_url: website.toString(), category: row.category ?? null,
        short_description: row.short_description ?? null, seo_title: row.seo_title ?? null,
        seo_description: row.seo_description ?? null, features, pricing_status: row.pricing_status ?? null,
        verified_at: row.verified_at ?? null, source_url: row.source_url ?? null
      });
    }
  } catch (error) {
    console.error("Autopilot sitemap lookup failed; only editorially reviewed pages will be submitted:", error instanceof Error ? error.message : String(error));
  }
} else {
  console.warn("Autopilot sitemap lookup skipped: Supabase build environment is not configured.");
}
// Ship the exact sitemap-eligible verified discoveries with the client bundle. This
// lets prerendered tool routes remain usable if the browser-side Supabase request fails.
const generatedToolsPath = path.join(root, "src", "data", "autopilotTools.generated.json");
fs.writeFileSync(generatedToolsPath, JSON.stringify(autopilotTools, null, 2) + "\n");
const featureLandingSlugs = ["doctor", "compare", "radar", "trust"];\nconst urls = ["/", "/finder", "/prompts", ...featureLandingSlugs.map(slug => `/${slug}`), ...categorySlugs.map(slug => `/category/${slug}`), ...indexableToolSlugs.map(slug => `/tool/${slug}`), ...autopilotToolSlugs.map(slug => `/tool/${slug}`), ...curatedPromptSlugs.map(slug => `/prompt/${slug}`)];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `  <url><loc>${origin}${url}</loc></url>`).join("\n")}\n</urlset>\n`;
fs.mkdirSync(path.join(root, "public"), { recursive: true });
fs.writeFileSync(path.join(root, "public", "sitemap-static.xml"), xml);
console.log(`Generated static sitemap with ${urls.length} URLs, including ${indexableToolSlugs.length} editorially profiled and ${autopilotToolSlugs.length} feature-verified autopilot tool pages plus ${curatedPromptSlugs.length} curated prompt pages; withheld ${withheldToolSlugs} thin curated tool pages pending editorial review.`);
