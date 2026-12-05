type ApiRequest = { method?: string };
type ApiResponse = {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  send(body: string): void;
};

const ORIGIN = "https://anjal-ai-directory.vercel.app";
const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }

  const urls = new Set<string>();
  try {
    const base = await fetch(`${ORIGIN}/sitemap-static.xml`, { signal: AbortSignal.timeout(8000) });
    if (base.ok) {
      const xml = await base.text();
      for (const match of xml.matchAll(/<loc>(https?:[^<]+)<\/loc>/g)) urls.add(match[1]);
    } else {
      console.error("Static sitemap fallback returned HTTP", base.status);
      urls.add(`${ORIGIN}/`);
    }
  } catch (error) {
    console.error("Static sitemap fallback failed", error instanceof Error ? error.message : String(error));
    urls.add(`${ORIGIN}/`);
  }

  // ANJAL_SUPABASE_URL is an explicit server-side URL setting. Keep the Vite
  // variable as a backwards-compatible fallback for existing deployments.
  const projectUrl = process.env.ANJAL_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  let dynamicCount = 0;
  if (projectUrl && publishableKey) {
    try {
      const endpoint = new URL("/rest/v1/ai_tool_discoveries", projectUrl);
      endpoint.searchParams.set("select", "slug,verification_status,name,official_url,short_description,seo_description,features");
      // RLS already restricts anonymous reads to published rows. Filter the
      // verified state below as well, so the API query stays aligned with that policy.
      endpoint.searchParams.set("publication_status", "eq.published");
      endpoint.searchParams.set("limit", "1000");
      const response = await fetch(endpoint, {
        headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const rows = await response.json() as Array<{ slug?: string | null; verification_status?: string | null; name?: string | null; official_url?: string | null; short_description?: string | null; seo_description?: string | null; features?: string[] | null }>;
        for (const row of rows) {
          const description = String(row.seo_description || row.short_description || "").trim();
          const features = Array.isArray(row.features) ? row.features.filter(value => typeof value === "string" && value.trim()) : [];
          let officialUrl: URL | null = null;
          try { officialUrl = new URL(row.official_url || ""); } catch { /* invalid provider URL */ }
          if (row.verification_status === "verified" && row.name?.trim() && description.length >= 120 && features.length >= 3 && officialUrl?.protocol === "https:" && row.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)) {
            urls.add(`${ORIGIN}/tool/${encodeURIComponent(row.slug)}`);
            dynamicCount++;
          }
        }
      } else {
        const detail = (await response.text()).slice(0, 500);
        console.error("Dynamic sitemap Supabase query failed", response.status, detail);
      }
    } catch (error) {
      console.error("Dynamic sitemap Supabase request failed", error instanceof Error ? error.message : String(error));
    }
  } else {
    console.error("Dynamic sitemap configuration missing", {
      hasProjectUrl: Boolean(projectUrl),
      hasPublishableKey: Boolean(publishableKey),
    });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls].map(url => `  <url><loc>${escapeXml(url)}</loc></url>`).join("\n")}\n</urlset>\n`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.setHeader("X-Sitemap-Dynamic-Urls", String(dynamicCount));
  return res.status(200).send(xml);
}
