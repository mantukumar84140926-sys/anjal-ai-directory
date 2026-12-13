import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const sitemapPath = path.join(root, "public", "sitemap-static.xml");
if (!fs.existsSync(dist)) throw new Error("dist/ is missing. Run the production build first.");
if (!fs.existsSync(sitemapPath)) throw new Error("public/sitemap-static.xml is missing. Generate the sitemap first.");

const sitemap = fs.readFileSync(sitemapPath, "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/g)].map(match => match[1]);
const duplicateUrls = sitemapUrls.length - new Set(sitemapUrls).size;
const toolSlugs = sitemapUrls
  .map(url => {
    try { return new URL(url).pathname.match(/^\/tool\/([^/]+)$/)?.[1] || null; }
    catch { return null; }
  })
  .filter(Boolean)
  .map(slug => decodeURIComponent(slug));

const stripHtml = value => value
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/\s+/g, " ")
  .trim();

const issues = [];
let checked = 0;
let missing = 0;
let noindex = 0;
let short = 0;
let missingCanonical = 0;
let indexablePages = 0;
const sitemapToolSet = new Set(toolSlugs);
const toolDetailSource = fs.readFileSync(path.join(root, "src", "pages", "ToolDetail.tsx"), "utf8");
const autopilotIndexabilityGuard = /noindex=\\{!profile\\s*&&\\s*tool\\.verificationStatus\\s*!==\\s*"Automated checks passed"\\}/.test(toolDetailSource);
if (!autopilotIndexabilityGuard) issues.push({ slug: "autopilot-tools", issue: "verified autopilot pages must not become noindex after client hydration", words: 0 });

if (duplicateUrls) issues.push({ slug: "sitemap", issue: duplicateUrls + " duplicate URL(s)", words: 0 });

const toolRoot = path.join(dist, "tool");
const toolDirs = fs.existsSync(toolRoot)
  ? fs.readdirSync(toolRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
  : [];

for (const slug of toolDirs) {
  const file = path.join(toolRoot, slug, "index.html");
  if (!fs.existsSync(file)) {
    if (sitemapToolSet.has(slug)) {
      missing++;
      issues.push({ slug, issue: "missing prerendered HTML", words: 0 });
    }
    continue;
  }

  checked++;
  const html = fs.readFileSync(file, "utf8");
  const text = stripHtml(html);
  const words = text ? text.split(/\s+/).length : 0;
  const hasNoindex = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
  const canonicalMatch = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/i);
  const expectedCanonical = "https://anjal-ai-directory.vercel.app/tool/" + encodeURIComponent(slug);

  if (hasNoindex) {
    noindex++;
    if (sitemapToolSet.has(slug)) issues.push({ slug, issue: "noindex page included in sitemap", words });
    continue;
  }

  indexablePages++;
  if (words < 180) {
    short++;
    issues.push({ slug, issue: "low rendered text (<180 words)", words });
  }
  if (!canonicalMatch || canonicalMatch[1] !== expectedCanonical) {
    missingCanonical++;
    issues.push({ slug, issue: "missing or incorrect self-canonical", words });
  }
}
// The AI Tool Finder is a sitemap landing page and must be crawlable.
const finderFile = path.join(dist, "finder", "index.html");
if (!fs.existsSync(finderFile)) {
  missing++;
  issues.push({ slug: "finder", issue: "missing prerendered AI Tool Finder HTML", words: 0 });
} else {
  const html = fs.readFileSync(finderFile, "utf8");
  const text = stripHtml(html);
  const words = text ? text.split(/\s+/).length : 0;
  const hasNoindex = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
  const canonicalMatch = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/i);
  if (hasNoindex) issues.push({ slug: "finder", issue: "AI Tool Finder is noindex", words });
  if (words < 180) {
    short++;
    issues.push({ slug: "finder", issue: "AI Tool Finder below 180 rendered words", words });
  }
  if (!canonicalMatch || canonicalMatch[1] !== "https://anjal-ai-directory.vercel.app/finder") {
    missingCanonical++;
    issues.push({ slug: "finder", issue: "missing or incorrect AI Tool Finder self-canonical", words });
  }
}

// The Prompt Library is listed in the sitemap, so require its HTML entry point.
const promptLibraryFile = path.join(dist, "prompts", "index.html");
if (!fs.existsSync(promptLibraryFile)) {
  missing++;
  issues.push({ slug: "prompts", issue: "missing prerendered Prompt Library HTML", words: 0 });
} else {
  const html = fs.readFileSync(promptLibraryFile, "utf8");
  const text = stripHtml(html);
  const words = text ? text.split(/\s+/).length : 0;
  const hasNoindex = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
  const canonicalMatch = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']([^"']+)["'])[^>]*>/i);
  if (hasNoindex) issues.push({ slug: "prompts", issue: "Prompt Library is noindex", words });
  if (words < 180) {
    short++;
    issues.push({ slug: "prompts", issue: "Prompt Library below 180 rendered words", words });
  }
  if (!canonicalMatch || canonicalMatch[1] !== "https://anjal-ai-directory.vercel.app/prompts") {
    missingCanonical++;
    issues.push({ slug: "prompts", issue: "missing or incorrect Prompt Library self-canonical", words });
  }
}

console.log("[SEO content audit] Sitemap URLs:", sitemapUrls.length);
console.log("[SEO content audit] Sitemap tool URLs:", toolSlugs.length);
console.log("[SEO content audit] All prerendered tool pages checked:", checked);
console.log("[SEO content audit] Indexable prerendered tool pages:", indexablePages);
console.log("[SEO content audit] Missing HTML:", missing);
console.log("[SEO content audit] Noindex pages excluded from sitemap:", noindex);
console.log("[SEO content audit] Indexable pages below 180 rendered words:", short);
console.log("[SEO content audit] Missing/incorrect canonical:", missingCanonical);

if (issues.length) {
  console.log("[SEO content audit] First 40 issues:");
  for (const issue of issues.slice(0, 40)) {
    console.log(" - /" + issue.slug + ": " + issue.issue + " (words: " + issue.words + ")");
  }
  throw new Error("SEO indexability gate failed: " + issues.length + " issue(s), " + short + " short indexable page(s), " + missing + " missing HTML, " + missingCanonical + " canonical issue(s), " + noindex + " noindex sitemap page(s).");
}

console.log("[SEO content audit] PASS: every indexable prerendered tool page has at least 180 rendered words and a self-canonical; noindex pages are excluded from the sitemap.");
