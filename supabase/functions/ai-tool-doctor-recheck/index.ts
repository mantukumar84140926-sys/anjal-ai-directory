import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const allowedOrigin = (origin: string | null) =>
  Boolean(origin && (origin === "https://anjal-ai-directory.vercel.app" || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)));
const headersFor = (origin: string | null) => ({
  "Access-Control-Allow-Origin": allowedOrigin(origin) ? origin! : "https://anjal-ai-directory.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const respond = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...headersFor(origin), "Content-Type": "application/json" } });

function isPublicIp(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\\[|\\]$/g, "");
  if (ip.includes(":")) {
    const normalized = ip.split("%")[0];
    return !(normalized === "::" || normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb") || normalized.startsWith("ff") || normalized.startsWith("::ffff:"));
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51) ||
    (a === 203 && b === 0));
}
async function assertPublicHost(host: string) {
  const records = await Promise.allSettled([Deno.resolveDns(host, "A"), Deno.resolveDns(host, "AAAA")]);
  const addresses = records.flatMap(result => result.status === "fulfilled" ? result.value : []);
  if (!addresses.length || addresses.some(address => !isPublicIp(address))) throw new Error("Official site host did not resolve exclusively to public IP addresses.");
}

function safeOfficialUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":") ||
      /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)) return null;
    return url;
  } catch { return null; }
}
function decode(value: string) {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function meta(html: string, key: string) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decode(match[1]);
  }
  return "";
}
function extractFeatures(html: string): string[] {
  const output: string[] = [];
  const seen = new Set<string>();
  const headings = [...html.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi)];
  for (let i = 0; i < headings.length; i++) {
    const heading = decode(headings[i][1]).toLowerCase();
    if (!/feature|capabilit|what (?:you can do|it does)|use cases?|solutions|workflow|built for/i.test(heading)) continue;
    const start = (headings[i].index || 0) + headings[i][0].length;
    const next = headings.slice(i + 1).find(item => Number(item[0].match(/^<h([1-4])/i)?.[1] || 2) <= Number(headings[i][0].match(/^<h([1-4])/i)?.[1] || 2));
    const section = html.slice(start, next?.index ?? Math.min(html.length, start + 12000));
    for (const item of section.matchAll(/<(?:li|p)\b[^>]*>([\s\S]*?)<\/(?:li|p)>/gi)) {
      const value = decode(item[1]);
      const key = value.toLowerCase();
      if (value.length < 18 || value.length > 220 || seen.has(key) ||
        !/\b(generate|create|edit|build|write|transcrib|translat|summari[sz]|chat|agent|workflow|automat|search|analy[sz]|code|prompt|image|video|audio|speech|voice|design|integrat|export|track|manage|convert|extract|deploy|debug|test|research|learn|teach)\w*/i.test(value)) continue;
      seen.add(key); output.push(value.slice(0, 220));
      if (output.length >= 8) return output;
    }
  }
  return output;
}
async function inspectOfficialHomepage(raw: string) {
  let url = safeOfficialUrl(raw);
  if (!url) throw new Error("Official URL failed HTTPS/public-host validation.");
  for (let attempt = 0; attempt < 3; attempt++) {
    await assertPublicHost(url.hostname);
    const response = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "AnjalAI-ToolDoctor/1.0 (+https://anjal-ai-directory.vercel.app)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(9000),
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Official site redirected without a location header.");
      const next = safeOfficialUrl(new URL(location, url).toString());
      if (!next || next.hostname.toLowerCase() !== url.hostname.toLowerCase()) throw new Error("Cross-host or unsafe redirect blocked.");
      await assertPublicHost(next.hostname);
      url = next; continue;
    }
    if (!response.ok) throw new Error(`Official homepage returned HTTP ${response.status}.`);
    if (!/text\/html|application\/xhtml\+xml/i.test(response.headers.get("content-type") || "")) throw new Error("Official homepage did not return HTML.");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Official homepage response body was unavailable.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < 500000) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, 500000 - total);
      chunks.push(chunk); total += chunk.length;
      if (chunk.length < value.length) break;
    }
    try { await reader.cancel(); } catch { /* response already closed */ }
    const bytes = new Uint8Array(total); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const html = new TextDecoder().decode(bytes);
    const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || meta(html, "og:title"));
    const description = meta(html, "description") || meta(html, "og:description");
    if (title.length < 4 || description.length < 30) throw new Error("Homepage metadata was incomplete; no evidence update was saved.");
    return { title: title.slice(0, 180), description: description.slice(0, 500), finalUrl: url.toString(), features: extractFeatures(html) };
  }
  throw new Error("Too many same-host redirects.");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headersFor(origin) });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);
  if (!allowedOrigin(origin)) return respond({ error: "Origin not allowed" }, 403, origin);

  const authorization = req.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return respond({ error: "Sign in is required to request a recheck." }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return respond({ error: "Server configuration incomplete." }, 503, origin);

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Your session is invalid. Please sign in again." }, 401, origin);
  const userId = authData.user.id;

  let payload: { slug?: unknown };
  try { payload = await req.json(); } catch { return respond({ error: "Invalid request body." }, 400, origin); }
  const slug = typeof payload.slug === "string" ? payload.slug.trim().toLowerCase() : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 90) return respond({ error: "Choose a valid published tool listing." }, 400, origin);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: tool, error: toolError } = await admin.from("ai_tool_discoveries")
    .select("id,name,slug,official_url,source_evidence")
    .eq("slug", slug).eq("verification_status", "verified").eq("publication_status", "published").maybeSingle();
  if (toolError) return respond({ error: "Could not load this directory listing." }, 500, origin);
  if (!tool) return respond({ error: "Only currently published directory listings can be rechecked." }, 404, origin);

  const now = Date.now();
  const userCutoff = new Date(now - 10 * 60 * 1000).toISOString();
  const toolCutoff = new Date(now - 60 * 60 * 1000).toISOString();
  const [userRecent, toolRecent] = await Promise.all([
    admin.from("tool_events").select("id").in("event_type", ["doctor_recheck_requested", "doctor_recheck_completed", "doctor_recheck_failed"])
      .filter("metadata->>user_id", "eq", userId).gte("created_at", userCutoff).limit(1),
    admin.from("tool_events").select("id").in("event_type", ["doctor_recheck_requested", "doctor_recheck_completed", "doctor_recheck_failed"])
      .eq("tool_slug", slug).gte("created_at", toolCutoff).limit(1),
  ]);
  if (userRecent.error || toolRecent.error) return respond({ error: "Could not verify the recheck rate limit." }, 500, origin);
  if (userRecent.data?.length) return respond({ error: "Please wait 10 minutes before requesting another tool recheck." }, 429, origin);
  if (toolRecent.data?.length) return respond({ error: "This listing was rechecked recently. Try again in about an hour." }, 429, origin);

  const requestEvent = await admin.from("tool_events").insert({
    event_type: "doctor_recheck_requested", tool_slug: slug,
    metadata: { user_id: userId, requested_at: new Date(now).toISOString() },
  }).select("id").single();
  if (requestEvent.error || !requestEvent.data?.id) return respond({ error: "Could not record the recheck request." }, 500, origin);

  try {
    const evidence = await inspectOfficialHomepage(tool.official_url);
    const previous = tool.source_evidence && typeof tool.source_evidence === "object" ? tool.source_evidence as Record<string, unknown> : {};
    const recheck = {
      status: "completed", checked_at: new Date().toISOString(), homepage_reachable: true,
      homepage_title: evidence.title, homepage_description: evidence.description,
      final_url: evidence.finalUrl, observed_features: evidence.features,
      note: "On-demand homepage evidence refresh only; this does not change publication status or the Trust & Evidence Score.",
    };
    const update = await admin.from("ai_tool_discoveries").update({
      source_evidence: { ...previous, manual_recheck: recheck },
      updated_at: new Date().toISOString(),
    }).eq("id", tool.id).eq("verification_status", "verified").eq("publication_status", "published");
    if (update.error) throw update.error;
    await admin.from("tool_events").update({ event_type: "doctor_recheck_completed", metadata: { user_id: userId, checked_at: recheck.checked_at, status: "completed" } }).eq("id", requestEvent.data.id);
    return respond({ success: true, tool: tool.name, checkedAt: recheck.checked_at, homepageTitle: evidence.title, homepageReachable: true, observedFeatures: evidence.features.length }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The official homepage could not be checked.";
    await admin.from("tool_events").update({ event_type: "doctor_recheck_failed", metadata: { user_id: userId, checked_at: new Date().toISOString(), status: "failed", error: message.slice(0, 300) } }).eq("id", requestEvent.data.id);
    return respond({ error: message }, 422, origin);
  }
});
