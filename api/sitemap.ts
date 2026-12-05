type ApiRequest = { method?: string };
type ApiResponse = {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  send(body: string): void;
};

const ORIGIN = "https://anjal-ai-directory.vercel.app";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }

  // The static sitemap is generated from the reviewed editorial-profile
  // allowlist. Autopilot discoveries stay out until an editor adds a full
  // profile, so thin or unreviewed pages cannot enter the sitemap.
  try {
    const response = await fetch(`${ORIGIN}/sitemap-static.xml`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      console.error("Static sitemap request failed", response.status);
      return res.status(503).send("Sitemap temporarily unavailable");
    }

    const xml = await response.text();
    if (!xml.includes("<urlset") || !xml.includes("</urlset>")) {
      console.error("Generated static sitemap is not a valid URL set");
      return res.status(503).send("Sitemap temporarily unavailable");
    }

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
    res.setHeader("X-Sitemap-Dynamic-Urls", "0");
    return res.status(200).send(xml);
  } catch (error) {
    console.error("Static sitemap request failed", error instanceof Error ? error.message : String(error));
    return res.status(503).send("Sitemap temporarily unavailable");
  }
}
