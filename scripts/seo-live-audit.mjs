import fs from "node:fs";
import path from "node:path";

const SITE_URL = (process.env.SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");
const SITE_ORIGIN = new URL(SITE_URL).origin;
const REPORT_DIR = process.env.SEO_REPORT_DIR || "seo-reports";
const MODE = process.argv.includes("--weekly") ? "weekly" : "daily";
const MAX_CRAWL_URLS = MODE === "weekly" ? 260 : 120;
const CONCURRENCY = 6;
const TIMEOUT_MS = 12000;

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractMatch(html, pattern) {
  const match = html.match(pattern);
  return match?.[1] ? decodeEntities(match[1]) : null;
}

function normalizeUrl(raw) {
  const u = new URL(raw);
  u.hash = "";
  return u.href.replace(/\/$/, "");
}

async function fetchWithTimeout(url) {
  const started = Date.now();
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "AnjalSEOMonitor/1.0 (+https://anjal-ai-directory.vercel.app)" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.text();
  return { response, body, durationMs: Date.now() - started };
}

async function run() {
  const generatedAt = new Date().toISOString();
  const findings = [];
  const pages = [];
  const inboundCounts = new Map();

  // 1. robots.txt
  const robotsUrl = `${SITE_URL}/robots.txt`;
  let robotsStatus = 0;
  let robotsHasSitemap = false;
  let robotsBlocksAll = false;
  try {
    const { response, body } = await fetchWithTimeout(robotsUrl);
    robotsStatus = response.status;
    robotsHasSitemap = /Sitemap:\s*https:\/\/anjal-ai-directory\.vercel\.app\/sitemap\.xml/i.test(body);
    robotsBlocksAll = /User-agent:\s*\*\s*[\s\S]*?Disallow:\s*\/(?:\s|$)/i.test(body);
    if (robotsStatus !== 200) findings.push({ severity: "critical", url: robotsUrl, issue: `robots.txt returned HTTP ${robotsStatus}` });
    if (robotsBlocksAll) findings.push({ severity: "critical", url: robotsUrl, issue: "robots.txt blocks all crawling" });
    if (!robotsHasSitemap) findings.push({ severity: "warning", url: robotsUrl, issue: "robots.txt missing canonical sitemap URL" });
  } catch (err) {
    findings.push({ severity: "critical", url: robotsUrl, issue: `robots.txt fetch failed: ${err.message}` });
  }

  // 2. Soft-404 check (reported as warning while SPA catch-all rewrite exists)
  const notFoundTestUrl = `${SITE_URL}/nonexistent-seo-audit-check-${Date.now()}`;
  let notFoundStatus = 0;
  try {
    const { response, body } = await fetchWithTimeout(notFoundTestUrl);
    notFoundStatus = response.status;
    if (notFoundStatus !== 404) {
      const noindexOn404 = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(body);
      findings.push({
        severity: "warning",
        url: notFoundTestUrl,
        issue: `Soft-404: unknown path returned HTTP ${notFoundStatus} (noindex: ${noindexOn404 ? "yes" : "no"})`,
      });
    }
  } catch (err) {
    findings.push({ severity: "warning", url: notFoundTestUrl, issue: `404 check failed: ${err.message}` });
  }

  // 3. sitemap.xml
  const sitemapUrl = `${SITE_URL}/sitemap.xml`;
  let allUrls = [];
  try {
    const { response, body } = await fetchWithTimeout(sitemapUrl);
    if (response.status !== 200) {
      findings.push({ severity: "critical", url: sitemapUrl, issue: `sitemap.xml returned HTTP ${response.status}` });
    } else {
      const matches = [...body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map((m) => m[1].trim());
      allUrls = [...new Set(matches.filter((u) => {
        try {
          return new URL(u).origin === SITE_ORIGIN;
        } catch {
          return false;
        }
      }))];
    }
  } catch (err) {
    findings.push({ severity: "critical", url: sitemapUrl, issue: `sitemap.xml fetch failed: ${err.message}` });
  }

  const urls = allUrls.slice(0, MAX_CRAWL_URLS);
  let svgOgImageCount = 0;

  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async (url) => {
      try {
        const { response, body, durationMs } = await fetchWithTimeout(url);
        const title = extractMatch(body, /<title[^>]*>([\s\S]*?)<\/title>/i);
        const description = extractMatch(body, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
          ?? extractMatch(body, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
        const canonical = extractMatch(body, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
          ?? extractMatch(body, /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
        const ogImage = extractMatch(body, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i);
        const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(body)
          || /noindex/i.test(response.headers.get("x-robots-tag") || "");
        const h1Count = [...body.matchAll(/<h1\b/gi)].length;
        const jsonLdCount = [...body.matchAll(/<script[^>]+type=["']application\/ld\+json["']/gi)].length;

        if (response.status !== 200) findings.push({ severity: "critical", url, issue: `HTTP ${response.status}` });
        if (noindex) findings.push({ severity: "critical", url, issue: "Sitemap URL contains noindex" });
        if (!title) findings.push({ severity: "warning", url, issue: "Missing <title>" });
        else if (title.length > 65) findings.push({ severity: "info", url, issue: `Long title (${title.length} chars)` });

        if (!description) findings.push({ severity: "warning", url, issue: "Missing meta description" });
        else if (description.length > 165) findings.push({ severity: "info", url, issue: `Long meta description (${description.length} chars)` });

        if (!canonical) findings.push({ severity: "warning", url, issue: "Missing canonical tag" });
        else if (normalizeUrl(new URL(canonical, url).href) !== normalizeUrl(url)) {
          findings.push({ severity: "warning", url, issue: `Non-self canonical: ${canonical}` });
        }

        if (ogImage && /\.svg(?:\?|$)/i.test(ogImage)) svgOgImageCount++;
        if (h1Count !== 1) findings.push({ severity: "info", url, issue: `H1 count is ${h1Count}` });
        if (jsonLdCount === 0) findings.push({ severity: "info", url, issue: "Missing JSON-LD structured data" });

        const sourceNorm = normalizeUrl(url);
        for (const match of body.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)) {
          try {
            const target = new URL(match[1], url);
            if (target.origin !== SITE_ORIGIN || target.search) continue;
            const targetNorm = normalizeUrl(target.href);
            if (targetNorm !== sourceNorm) {
              inboundCounts.set(targetNorm, (inboundCounts.get(targetNorm) || 0) + 1);
            }
          } catch {
            // ignore invalid href
          }
        }

        pages.push({ url, status: response.status, durationMs, title, description, descriptionLength: description?.length || 0, canonical, ogImage, h1Count, jsonLdCount });
      } catch (err) {
        findings.push({ severity: "critical", url, issue: `Fetch failed: ${err.message}` });
      }
    }));
  }

  if (svgOgImageCount > 0) {
    findings.push({ severity: "info", url: SITE_URL, issue: `${svgOgImageCount} checked pages use SVG og:image (PNG/JPG 1200x630 recommended for social/search previews)` });
  }

  const byTitle = new Map();
  const byDesc = new Map();
  for (const page of pages) {
    if (page.title) byTitle.set(page.title, [...(byTitle.get(page.title) || []), page.url]);
    if (page.description) byDesc.set(page.description, [...(byDesc.get(page.description) || []), page.url]);
  }
  for (const [title, list] of byTitle.entries()) {
    if (list.length > 1) findings.push({ severity: "warning", url: list.join(", "), issue: `Duplicate title "${title}" on ${list.length} pages` });
  }
  for (const [desc, list] of byDesc.entries()) {
    if (list.length > 1) findings.push({ severity: "warning", url: list.join(", "), issue: `Duplicate meta description (${desc.slice(0, 60)}...) on ${list.length} pages` });
  }

  let orphanCandidates = [];
  if (MODE === "weekly") {
    orphanCandidates = urls
      .map((u) => ({ url: u, inbound: inboundCounts.get(normalizeUrl(u)) || 0 }))
      .filter((item) => item.inbound === 0)
      .sort((a, b) => a.inbound - b.inbound);
  }

  const counts = {
    critical: findings.filter((f) => f.severity === "critical").length,
    warning: findings.filter((f) => f.severity === "warning").length,
    info: findings.filter((f) => f.severity === "info").length,
  };
  const avgTtfb = pages.length ? Math.round(pages.reduce((sum, p) => sum + p.durationMs, 0) / pages.length) : 0;

  const summary = { site: SITE_URL, mode: MODE, generatedAt, sitemapTotal: allUrls.length, urlsChecked: pages.length, robotsStatus, robotsHasSitemap, robotsBlocksAll, notFoundStatus, avgResponseMs: avgTtfb, counts, findings, ...(MODE === "weekly" ? { orphanCandidates } : {}) };

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, `${MODE}-report.json`), JSON.stringify(summary, null, 2));

  const md = [
    `# Anjal AI Directory ${MODE === "weekly" ? "Weekly SEO Performance & Internal-Link" : "Daily Live Technical SEO"} Report`,
    "",
    `- **Site:** ${SITE_URL}`,
    `- **Generated:** ${generatedAt}`,
    `- **Sitemap URLs checked:** ${pages.length}/${allUrls.length}`,
    `- **robots.txt:** HTTP ${robotsStatus} (sitemap: ${robotsHasSitemap ? "yes" : "no"}, blocksAll: ${robotsBlocksAll ? "yes" : "no"})`,
    `- **404 check:** HTTP ${notFoundStatus}`,
    `- **Average fetch time:** ${avgTtfb} ms`,
    `- **Findings:** ${counts.critical} critical, ${counts.warning} warning, ${counts.info} info`,
    "",
    "## Findings",
    ...(findings.length
      ? findings.slice(0, 60).map((f) => `- **[${f.severity.toUpperCase()}]** \`${f.url}\` — ${f.issue}`)
      : ["- No issues detected."]),
  ];

  if (MODE === "weekly") {
    md.push("", "## Potential Orphan Pages (0 inbound HTML links among crawled URLs)");
    md.push(...(orphanCandidates.length ? orphanCandidates.slice(0, 30).map((p) => `- \`${p.url}\``) : ["- None detected."]));
  }

  fs.writeFileSync(path.join(REPORT_DIR, `${MODE}-report.md`), md.join("\n") + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join("\n") + "\n");
  }

  console.log(`Anjal ${MODE} live SEO audit complete: ${pages.length}/${allUrls.length} URLs checked, ${counts.critical} critical, ${counts.warning} warning, ${counts.info} info.`);
  if (counts.critical > 0) process.exitCode = 1;
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
