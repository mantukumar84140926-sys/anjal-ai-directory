import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const sitemapPath = path.join(root, "public", "sitemap-static.xml");
if (!fs.existsSync(dist)) throw new Error("dist/ is missing. Run the production build first.");
if (!fs.existsSync(sitemapPath)) throw new Error("public/sitemap-static.xml is missing. Generate the sitemap first.");

const sitemap = fs.readFileSync(sitemapPath, "utf8");
const toolSlugs = [...sitemap.matchAll(/<loc>https?:\/\/[^<]+\/tool\/([^<]+)<\/loc>/g)]
  .map(match => decodeURIComponent(match[1]))
  .filter((slug, index, all) => all.indexOf(slug) === index);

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

const issues = [];\nconst sitemapUrls = [...sitemap.matchAll(/<loc>(https?:\\/\\/[^<]+)<\\/loc>/g)].map(match => match[1]);\nconst duplicateUrls = sitemapUrls.length - new Set(sitemapUrls).size;\nif (duplicateUrls) issues.push({ slug: "sitemap", issue: `${duplicateUrls} duplicate URL(s)`, words: 0 });
let checked = 0;
let missing = 0;
let noindex = 0;
let short = 0;
let missingCanonical = 0;
for (const slug of toolSlugs) {
  const file = path.join(dist, "tool", slug, "index.html");
  if (!fs.existsSync(file)) {
    missing++;
    issues.push({ slug, issue: "missing prerendered HTML", words: 0 });
    continue;
  }
  checked++;
  const html = fs.readFileSync(file, "utf8");
  const text = stripHtml(html);
  const words = text ? text.split(/\s+/).length : 0;
  const hasNoindex = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
  const hasCanonical = /<link\s+rel=["']canonical["']\s+href=["'][^"']+["']/i.test(html);
  if (hasNoindex) {\n    noindex++;\n    issues.push({ slug, issue: "noindex page included in sitemap", words });\n  }
  if (!hasCanonical) {
    missingCanonical++;
    issues.push({ slug, issue: "missing canonical", words });
  }
  if (!hasNoindex && words < 180) {
    short++;
    issues.push({ slug, issue: "low rendered text (<180 words)", words });
  }
}
console.log("[SEO content audit] Sitemap tool URLs:", toolSlugs.length);
console.log("[SEO content audit] Prerendered checked:", checked);
console.log("[SEO content audit] Missing HTML:", missing);
console.log("[SEO content audit] Explicit noindex:", noindex);
console.log("[SEO content audit] Indexable pages below 180 rendered words:", short);
console.log("[SEO content audit] Missing canonical:", missingCanonical);
if (issues.length) {
  console.log("[SEO content audit] First 40 issues:");
  for (const issue of issues.slice(0, 40)) {
    console.log(` - /${issue.slug}: ${issue.issue} (words: ${issue.words})`);
  }
}
\nif (issues.length > 0 || missing > 0 || missingCanonical > 0 || noindex > 0 || short > 0) {\n  throw new Error(`SEO indexability gate failed: ${issues.length} issue(s), ${short} short indexable page(s), ${missing} missing HTML, ${missingCanonical} missing canonical, ${noindex} noindex sitemap page(s).`);\n}\nconsole.log("[SEO content audit] PASS: every sitemap tool page has rendered content, a self-canonical and indexable robots directives.");\n