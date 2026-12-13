import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const overrideFile = path.join(root, "src", "data", "seoOverrides.json");
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("dist/index.html not found; run after prerender.");
const overrides = JSON.parse(fs.readFileSync(overrideFile, "utf8"));
if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) throw new Error("SEO overrides must be a route-keyed object.");

let applied = 0;
for (const [rawRoute, value] of Object.entries(overrides)) {
  const route = rawRoute.replace(/\/+$/, "") || "/";
  if (!route.startsWith("/") || route.startsWith("//") || /[?#\\]/.test(route) || route.split("/").some(part => part === "." || part === "..")) {
    throw new Error(`Unsafe SEO override route: ${rawRoute}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid SEO override for ${route}`);
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const description = typeof value.description === "string" ? value.description.trim() : "";
  if (!title && !description) throw new Error(`SEO override for ${route} has no title or description`);
  if (title && (title.length < 20 || title.length > 70 || /[<>]/.test(title))) throw new Error(`Title length/content rejected for ${route}`);
  if (description && (description.length < 70 || description.length > 200 || /[<>]/.test(description))) throw new Error(`Description length/content rejected for ${route}`);

  const output = route === "/" ? path.join(dist, "index.html") : path.join(dist, ...route.slice(1).split("/"), "index.html");
  if (!output.startsWith(dist + path.sep) && output !== path.join(dist, "index.html")) throw new Error(`SEO override escaped dist directory: ${route}`);
  if (!fs.existsSync(output)) throw new Error(`SEO override route was not prerendered: ${route}`);
  let html = fs.readFileSync(output, "utf8");
  const canonicalBefore = (html.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi) || []);
  const robotsBefore = (html.match(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/gi) || []);
  if (canonicalBefore.length !== 1 || robotsBefore.length > 1) throw new Error(`Unexpected canonical/robots tags on ${route}`);

  if (title) {
    const titleTags = html.match(/<title\b[^>]*>[\s\S]*?<\/title>/gi) || [];
    if (titleTags.length !== 1) throw new Error(`Expected exactly one title on ${route}`);
    html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  }
  if (description) {
    const tags = html.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/gi) || [];
    if (tags.length !== 1) throw new Error(`Expected exactly one meta description on ${route}`);
    const updated = tags[0].replace(/\bcontent=(["'])[\s\S]*?\1/i, `content="${escapeHtml(description)}"`);
    if (updated === tags[0]) throw new Error(`Could not safely update meta description on ${route}`);
    html = html.replace(tags[0], updated);
  }

  const canonicalAfter = (html.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi) || []);
  const robotsAfter = (html.match(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/gi) || []);
  if (canonicalAfter.length !== 1 || canonicalAfter[0] !== canonicalBefore[0]) throw new Error(`Canonical changed during metadata override on ${route}`);
  if (robotsAfter.length !== robotsBefore.length || (robotsBefore[0] && robotsAfter[0] !== robotsBefore[0])) throw new Error(`Robots directive changed during metadata override on ${route}`);
  fs.writeFileSync(output, html);
  applied++;
}
console.log(`SEO metadata overrides applied: ${applied}`);
