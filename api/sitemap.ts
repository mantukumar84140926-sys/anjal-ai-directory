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
    }
  } catch {
    urls.add(`${ORIGIN}/`);
  }

  const projectUrl = process.env.VITE_SUPABASE_URL;
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (projectUrl && publishableKey) {
    try {
      const endpoint = new URL("/rest/v1/ai_tool_discoveries", projectUrl);
      endpoint.searchParams.set("select", "slug");
      endpoint.searchParams.set("publication_status", "eq.published");
      endpoint.searchParams.set("verification_status", "eq.verified");
      endpoint.searchParams.set("limit", "1000");
      const response = await fetch(endpoint, {
        headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const rows = await response.json() as Array<{ slug?: string | null }>;
        for (const row of rows) {
          if (row.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)) {
            urls.add(`${ORIGIN}/tool/${encodeURIComponent(row.slug)}`);
          }
        }
      }
    } catch {
      // Keep the existing static sitemap available if the dynamic catalog is temporarily unavailable.
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls].map(url => `  <url><loc>${escapeXml(url)}</loc></url>`).join("\n")}\n</urlset>\n`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(xml);
}
